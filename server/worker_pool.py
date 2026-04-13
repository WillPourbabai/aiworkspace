"""Worker pool that manages concurrent Claude Code CLI subprocesses.

Key safety features:
- Semaphore limits concurrent sessions (default 3)
- Per-repo locking prevents two coder agents from modifying the same repo
- Timeout kills hung processes
- Each task gets an isolated working directory
"""

import asyncio
import logging
import platform
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from server.config import MAX_CONCURRENT_AGENTS, AGENT_TIMEOUT_SECONDS, CLAUDE_CODE_CMD, LOG_DIR
from server.database import get_db

# Thread pool for running subprocess on Windows (asyncio subprocess is broken)
_thread_pool = ThreadPoolExecutor(max_workers=MAX_CONCURRENT_AGENTS + 1)
from server.queue import mark_running, mark_completed, mark_failed, add_log

logger = logging.getLogger("worker_pool")

# Semaphore to limit concurrent Claude Code sessions
_semaphore = asyncio.Semaphore(MAX_CONCURRENT_AGENTS)

# Per-repo locks to prevent concurrent coder access to the same repo
_repo_locks: dict[str, asyncio.Lock] = {}

# Track running processes for cancellation
_running_processes: dict[int, asyncio.subprocess.Process] = {}


def _get_repo_lock(repo_path: str) -> asyncio.Lock:
    if repo_path not in _repo_locks:
        _repo_locks[repo_path] = asyncio.Lock()
    return _repo_locks[repo_path]


async def execute_task(task: dict, soul_prompt: str):
    """Execute a task by spawning a Claude Code CLI subprocess.

    Args:
        task: Task dict from the database
        soul_prompt: The SOUL.md content for the agent
    """
    task_id = task["id"]
    agent_name = task["agent"]
    input_text = task["input"]

    # Soul goes as system prompt, task input as user prompt

    # Resolve workspace: use project repo_path if available, else temp dir
    project_id = task.get("project_id")
    repo_path = None
    if project_id:
        async with get_db() as db:
            rows = await db.execute_fetchall(
                "SELECT repo_path FROM projects WHERE id = ?", (project_id,)
            )
            if rows and rows[0]["repo_path"]:
                repo_path = rows[0]["repo_path"]

    if repo_path and Path(repo_path).is_dir():
        workspace = Path(repo_path)
        logger.info(f"Task {task_id}: using project repo at {workspace}")
    else:
        workspace = Path(tempfile.mkdtemp(prefix=f"agent-{task_id}-"))
        logger.info(f"Task {task_id}: using temp workspace at {workspace}")

    repo_lock = None
    if agent_name == "coder" and repo_path:
        repo_lock = _get_repo_lock(repo_path)

    try:
        if repo_lock:
            await repo_lock.acquire()

        async with _semaphore:
            await mark_running(task_id, agent_name)
            await add_log(task_id, f"Agent '{agent_name}' starting in {workspace}")

            # Write soul to temp file (don't pollute project repos)
            soul_dir = Path(tempfile.mkdtemp(prefix=f"soul-{task_id}-"))
            soul_file = soul_dir / "_soul.md"
            soul_file.write_text(soul_prompt, encoding="utf-8")

            # Build command: soul as system prompt file, task as user prompt
            cmd_args = [
                CLAUDE_CODE_CMD, "--print", "--dangerously-skip-permissions",
                "--append-system-prompt-file", str(soul_file),
                "-p", input_text,
            ]

            # Run subprocess in a thread (asyncio subprocess is broken on Windows)
            def _run_cli():
                return subprocess.run(
                    cmd_args,
                    cwd=str(workspace),
                    capture_output=True,
                    timeout=AGENT_TIMEOUT_SECONDS,
                )

            loop = asyncio.get_event_loop()
            try:
                result = await loop.run_in_executor(_thread_pool, _run_cli)
            except subprocess.TimeoutExpired:
                await mark_failed(task_id, agent_name, f"Timed out after {AGENT_TIMEOUT_SECONDS}s")
                await add_log(task_id, f"TIMEOUT after {AGENT_TIMEOUT_SECONDS}s", "error")
                return

            output = result.stdout.decode("utf-8", errors="replace")
            errors = result.stderr.decode("utf-8", errors="replace")

            # Write subprocess output to log file
            log_file = LOG_DIR / f"task-{task_id}.log"
            log_file.write_text(f"=== STDOUT ===\n{output}\n\n=== STDERR ===\n{errors}")

            if result.returncode == 0:
                await mark_completed(task_id, agent_name, output)
                await add_log(task_id, f"Completed successfully ({len(output)} chars output)")
            else:
                error_msg = errors[:500] if errors else f"Exit code {result.returncode}"
                await mark_failed(task_id, agent_name, error_msg)
                await add_log(task_id, f"Failed: {error_msg}", "error")

    except asyncio.CancelledError:
        await mark_failed(task_id, agent_name, "Cancelled")
        await add_log(task_id, "Task cancelled", "warn")
    except Exception as e:
        error_detail = f"{type(e).__name__}: {e}" if str(e) else f"{type(e).__name__} (no message)"
        await mark_failed(task_id, agent_name, error_detail)
        await add_log(task_id, f"Unexpected error: {error_detail}", "error")
        logger.exception(f"Task {task_id} failed with unexpected error")
    finally:
        _running_processes.pop(task_id, None)
        if repo_lock and repo_lock.locked():
            repo_lock.release()
        # Clean up soul file
        if 'soul_dir' in dir():
            shutil.rmtree(soul_dir, ignore_errors=True)
        # Clean up temp workspace (only if we created one, not project repos)
        if not repo_path and task.get("status") == "completed":
            shutil.rmtree(workspace, ignore_errors=True)


async def cancel_running_task(task_id: int) -> bool:
    """Kill a running Claude Code subprocess."""
    process = _running_processes.get(task_id)
    if process and process.returncode is None:
        process.kill()
        return True
    return False


def get_active_count() -> int:
    """Return how many tasks are currently running."""
    return MAX_CONCURRENT_AGENTS - _semaphore._value


def get_running_task_ids() -> list[int]:
    """Return IDs of all currently running tasks."""
    return list(_running_processes.keys())
