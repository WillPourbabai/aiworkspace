"""Async task queue backed by SQLite.

Tasks flow through: pending -> queued -> running -> completed/failed/cancelled
The queue respects blocked_by_task_id — a task won't be dispatched until its
blocker completes.
"""

import asyncio
from datetime import datetime, timezone

from server.database import get_db


async def enqueue_task(
    agent: str,
    input_text: str,
    project_id: int | None = None,
    parent_task_id: int | None = None,
    blocked_by_task_id: int | None = None,
    source: str = "dashboard",
    source_chat_id: str = "",
    priority: int = 0,
) -> int:
    """Create a new task and return its ID."""
    async with get_db() as db:
        cursor = await db.execute(
            """INSERT INTO tasks
               (agent, input, project_id, parent_task_id, blocked_by_task_id,
                source, source_chat_id, priority, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')""",
            (agent, input_text, project_id, parent_task_id,
             blocked_by_task_id, source, source_chat_id, priority),
        )
        task_id = cursor.lastrowid
        await db.commit()
        return task_id


async def get_next_task() -> dict | None:
    """Get the highest-priority pending task that isn't blocked.

    Returns None if no tasks are ready to run.
    """
    async with get_db() as db:
        row = await db.execute_fetchall(
            """SELECT t.* FROM tasks t
               LEFT JOIN tasks blocker ON t.blocked_by_task_id = blocker.id
               WHERE t.status = 'pending'
                 AND (t.blocked_by_task_id IS NULL
                      OR blocker.status = 'completed')
               ORDER BY t.priority DESC, t.created_at ASC
               LIMIT 1"""
        )
        if not row:
            return None
        task = dict(row[0])
        # Mark as queued
        await db.execute(
            "UPDATE tasks SET status = 'queued' WHERE id = ?",
            (task["id"],),
        )
        await db.commit()
        return task


async def mark_running(task_id: int, agent_name: str):
    """Mark a task as running and update agent state."""
    now = datetime.now(timezone.utc).isoformat()
    async with get_db() as db:
        await db.execute(
            "UPDATE tasks SET status = 'running', started_at = ? WHERE id = ?",
            (now, task_id),
        )
        await db.execute(
            "UPDATE agent_state SET status = 'busy', current_task_id = ?, last_active_at = ? WHERE name = ?",
            (task_id, now, agent_name),
        )
        await db.commit()


async def mark_completed(task_id: int, agent_name: str, output: str):
    """Mark a task as completed with its output."""
    now = datetime.now(timezone.utc).isoformat()
    async with get_db() as db:
        await db.execute(
            "UPDATE tasks SET status = 'completed', output = ?, completed_at = ? WHERE id = ?",
            (output, now, task_id),
        )
        await db.execute(
            "UPDATE agent_state SET status = 'idle', current_task_id = NULL, last_active_at = ? WHERE name = ?",
            (now, agent_name),
        )
        await db.commit()


async def mark_failed(task_id: int, agent_name: str, error: str):
    """Mark a task as failed with the error message."""
    now = datetime.now(timezone.utc).isoformat()
    async with get_db() as db:
        await db.execute(
            "UPDATE tasks SET status = 'failed', error = ?, completed_at = ? WHERE id = ?",
            (error, now, task_id),
        )
        await db.execute(
            "UPDATE agent_state SET status = 'idle', current_task_id = NULL, last_active_at = ? WHERE name = ?",
            (now, agent_name),
        )
        await db.commit()


async def cancel_task(task_id: int) -> bool:
    """Cancel a pending or running task. Returns True if cancelled."""
    async with get_db() as db:
        cursor = await db.execute(
            "UPDATE tasks SET status = 'cancelled', completed_at = ? WHERE id = ? AND status IN ('pending', 'queued', 'running')",
            (datetime.now(timezone.utc).isoformat(), task_id),
        )
        await db.commit()
        return cursor.rowcount > 0


async def add_log(task_id: int, message: str, level: str = "info"):
    """Add a log entry for a task."""
    async with get_db() as db:
        await db.execute(
            "INSERT INTO log_entries (task_id, level, message) VALUES (?, ?, ?)",
            (task_id, level, message),
        )
        await db.commit()


async def get_task(task_id: int) -> dict | None:
    """Get a task by ID."""
    async with get_db() as db:
        rows = await db.execute_fetchall(
            "SELECT * FROM tasks WHERE id = ?", (task_id,)
        )
        return dict(rows[0]) if rows else None


async def get_task_logs(task_id: int, limit: int = 100) -> list[dict]:
    """Get log entries for a task."""
    async with get_db() as db:
        rows = await db.execute_fetchall(
            "SELECT * FROM log_entries WHERE task_id = ? ORDER BY created_at DESC LIMIT ?",
            (task_id, limit),
        )
        return [dict(r) for r in rows]
