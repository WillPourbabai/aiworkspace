"""ClassifierAgent — routes incoming messages to the right agent(s).

Handles slash commands directly. For natural language, uses Claude Code
to classify and optionally chain multiple agents.
"""

import asyncio
import json
import platform
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor

from server.config import CLAUDE_CODE_CMD

_classifier_pool = ThreadPoolExecutor(max_workers=2)
from server.queue import enqueue_task

# Slash command mapping
SLASH_COMMANDS = {
    "/research": "researcher",
    "/code": "coder",
    "/project": "project_manager",
    "/write": "writer",
}

CLASSIFICATION_PROMPT = """You are a task classifier. Given a user message, decide which agent(s) should handle it.

Available agents:
- researcher: web search, reading, summarizing findings
- coder: writing code, running tests, building software
- project_manager: breaking down goals, tracking tasks, planning
- writer: drafting documents, emails, reports

Respond with ONLY valid JSON (no markdown, no explanation):
{
  "tasks": [
    {"agent": "agent_name", "input": "what this agent should do", "depends_on_previous": false}
  ]
}

If the task requires multiple agents in sequence (e.g., research then build), set depends_on_previous to true for later tasks.
If it's a simple status check or greeting, use: {"tasks": []}

User message: """


async def classify_and_dispatch(
    message: str,
    source: str = "dashboard",
    source_chat_id: str = "",
    project_id: int | None = None,
) -> dict:
    """Classify a message and create task(s) for the right agent(s)."""

    # Handle slash commands directly — no AI needed
    for cmd, agent in SLASH_COMMANDS.items():
        if message.strip().lower().startswith(cmd):
            task_input = message.strip()[len(cmd):].strip()
            if not task_input:
                return {"error": f"Usage: {cmd} <description>"}
            task_id = await enqueue_task(
                agent=agent,
                input_text=task_input,
                project_id=project_id,
                source=source,
                source_chat_id=source_chat_id,
            )
            return {"tasks": [{"id": task_id, "agent": agent, "status": "pending"}]}

    # Handle /status command
    if message.strip().lower() == "/status":
        return {"type": "status_request"}

    # Handle /stop command
    if message.strip().lower() == "/stop":
        return {"type": "stop_request"}

    # Natural language — use Claude Code to classify
    try:
        cmd_args = [CLAUDE_CODE_CMD, "--print", "-p", CLASSIFICATION_PROMPT + message]

        def _run_classifier():
            return subprocess.run(
                cmd_args,
                capture_output=True,
                timeout=30,
            )

        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(_classifier_pool, _run_classifier)
        raw = result.stdout.decode("utf-8", errors="replace").strip()

        # Extract JSON from response (Claude may wrap it in markdown)
        json_match = re.search(r'\{.*\}', raw, re.DOTALL)
        if not json_match:
            # Fallback: treat as a coder task
            task_id = await enqueue_task(
                agent="coder", input_text=message,
                project_id=project_id, source=source,
                source_chat_id=source_chat_id,
            )
            return {"tasks": [{"id": task_id, "agent": "coder", "status": "pending"}]}

        classification = json.loads(json_match.group())
        tasks_spec = classification.get("tasks", [])

        if not tasks_spec:
            return {"message": "No actionable task detected. Try being more specific or use a slash command."}

        # Create tasks, respecting dependency chains
        created = []
        prev_task_id = None
        for spec in tasks_spec:
            blocked_by = prev_task_id if spec.get("depends_on_previous") else None
            task_id = await enqueue_task(
                agent=spec["agent"],
                input_text=spec["input"],
                project_id=project_id,
                blocked_by_task_id=blocked_by,
                source=source,
                source_chat_id=source_chat_id,
            )
            created.append({"id": task_id, "agent": spec["agent"], "status": "pending"})
            prev_task_id = task_id

        return {"tasks": created}

    except (asyncio.TimeoutError, json.JSONDecodeError, Exception) as e:
        # On any failure, fall back to coder agent
        task_id = await enqueue_task(
            agent="coder", input_text=message,
            project_id=project_id, source=source,
            source_chat_id=source_chat_id,
        )
        return {
            "tasks": [{"id": task_id, "agent": "coder", "status": "pending"}],
            "warning": f"Classification failed ({e}), defaulted to coder agent",
        }
