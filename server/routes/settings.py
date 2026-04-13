"""Settings endpoints for SOUL.md management and agent dry runs."""

import re
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from server.config import SOULS_DIR, AGENT_NAMES, CLAUDE_CODE_CMD

router = APIRouter(prefix="/settings", tags=["settings"])

# Patterns that should trigger a warning in SOUL.md
DANGEROUS_PATTERNS = [
    r"rm\s+-rf",
    r"sudo\s+",
    r"push\s+--force",
    r"DROP\s+TABLE",
    r"DELETE\s+FROM\s+\*",
    r"chmod\s+777",
]


class SoulUpdate(BaseModel):
    content: str


class DryRunRequest(BaseModel):
    agent: str
    soul_content: str | None = None
    test_prompt: str | None = None


def _validate_soul(content: str) -> dict:
    """Validate SOUL.md content, return warnings."""
    warnings = []
    if not content.strip():
        return {"valid": False, "warnings": ["SOUL.md cannot be empty"]}
    if len(content) > 5000:
        warnings.append(f"SOUL.md is {len(content)} chars — consider trimming for focused agent behavior")
    for pattern in DANGEROUS_PATTERNS:
        if re.search(pattern, content, re.IGNORECASE):
            warnings.append(f"Potentially dangerous pattern found: {pattern}")
    return {"valid": True, "warnings": warnings}


@router.get("/souls")
async def list_souls():
    """List all agent SOUL.md files and their content."""
    souls = {}
    for agent in AGENT_NAMES:
        path = SOULS_DIR / f"{agent}.md"
        if path.exists():
            souls[agent] = path.read_text(encoding="utf-8")
        else:
            souls[agent] = ""
    return souls


@router.get("/souls/{agent}")
async def get_soul(agent: str):
    if agent not in AGENT_NAMES:
        raise HTTPException(404, f"Unknown agent: {agent}")
    path = SOULS_DIR / f"{agent}.md"
    content = path.read_text(encoding="utf-8") if path.exists() else ""
    validation = _validate_soul(content) if content else {"valid": True, "warnings": []}
    return {"agent": agent, "content": content, **validation}


@router.put("/souls/{agent}")
async def update_soul(agent: str, body: SoulUpdate):
    if agent not in AGENT_NAMES:
        raise HTTPException(404, f"Unknown agent: {agent}")
    validation = _validate_soul(body.content)
    path = SOULS_DIR / f"{agent}.md"
    path.write_text(body.content, encoding="utf-8")
    return {"agent": agent, "saved": True, **validation}


# Default test prompts per agent type
DEFAULT_TEST_PROMPTS = {
    "classifier": "Classify this message: 'Research the best Python web frameworks and then build me a comparison page'",
    "researcher": "Give a brief summary of what WebSockets are and when to use them.",
    "coder": "Write a Python function that checks if a string is a palindrome. Include a test.",
    "project_manager": "Break down this goal into tasks: 'Launch a personal blog website'",
    "writer": "Write a short professional email requesting a meeting to discuss Q2 goals.",
}


@router.post("/souls/{agent}/dry-run")
async def dry_run_agent(agent: str, body: DryRunRequest):
    """Test an agent's SOUL.md with a canned prompt without affecting real tasks."""
    import asyncio

    if agent not in AGENT_NAMES:
        raise HTTPException(404, f"Unknown agent: {agent}")

    # Use provided soul content or read from file
    soul = body.soul_content
    if soul is None:
        path = SOULS_DIR / f"{agent}.md"
        soul = path.read_text(encoding="utf-8") if path.exists() else ""

    test_prompt = body.test_prompt or DEFAULT_TEST_PROMPTS.get(agent, "Say hello and describe your role.")
    full_prompt = f"{soul}\n\n---\nTask: {test_prompt}"

    try:
        process = await asyncio.create_subprocess_exec(
            CLAUDE_CODE_CMD,
            "--print",
            "-p", full_prompt,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(
            process.communicate(), timeout=60
        )
        output = stdout.decode("utf-8", errors="replace")
        return {
            "agent": agent,
            "test_prompt": test_prompt,
            "output": output,
            "exit_code": process.returncode,
            "chars": len(output),
        }
    except asyncio.TimeoutError:
        return {
            "agent": agent,
            "test_prompt": test_prompt,
            "output": "",
            "exit_code": -1,
            "error": "Dry run timed out after 60s",
        }
