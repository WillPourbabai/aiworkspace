"""Shared utilities for Telegram and Discord bots."""

import aiohttp

API_BASE = "http://127.0.0.1:8000/api"


async def send_chat(message: str, source: str, source_chat_id: str = "", project_id: int | None = None) -> dict:
    """Send a message to the dispatcher and return the response."""
    async with aiohttp.ClientSession() as session:
        async with session.post(
            f"{API_BASE}/chat",
            json={
                "message": message,
                "source": source,
                "source_chat_id": source_chat_id,
                "project_id": project_id,
            },
        ) as resp:
            return await resp.json()


async def get_status() -> list[dict]:
    """Get all agent statuses."""
    async with aiohttp.ClientSession() as session:
        async with session.get(f"{API_BASE}/agents/status") as resp:
            return await resp.json()


async def get_task(task_id: int) -> dict:
    """Get a task's details."""
    async with aiohttp.ClientSession() as session:
        async with session.get(f"{API_BASE}/tasks/{task_id}") as resp:
            return await resp.json()


async def cancel_all_tasks() -> dict:
    """Cancel all running and pending tasks."""
    async with aiohttp.ClientSession() as session:
        async with session.get(f"{API_BASE}/tasks?status=running") as resp:
            running = await resp.json()
        async with session.get(f"{API_BASE}/tasks?status=pending") as resp:
            pending = await resp.json()

        cancelled = 0
        for task in running + pending:
            async with session.post(f"{API_BASE}/tasks/{task['id']}/cancel") as resp:
                if resp.status == 200:
                    cancelled += 1
        return {"cancelled": cancelled}


def format_status(agents: list[dict]) -> str:
    """Format agent status for chat display."""
    lines = ["**Agent Status:**"]
    icons = {"idle": "⚪", "busy": "🟢", "error": "🔴"}
    for agent in agents:
        icon = icons.get(agent["status"], "❓")
        name = agent["name"].replace("_", " ").title()
        task_info = f" (task #{agent['current_task_id']})" if agent.get("current_task_id") else ""
        lines.append(f"{icon} {name}: {agent['status']}{task_info}")
    return "\n".join(lines)


def format_tasks(tasks: list[dict]) -> str:
    """Format task list for display."""
    if not tasks:
        return "No tasks created."
    lines = []
    for t in tasks:
        lines.append(f"• Task #{t['id']} → **{t['agent']}** ({t['status']})")
    return "\n".join(lines)
