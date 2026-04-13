"""Main dispatcher loop — polls the queue and executes tasks.

Runs as a background asyncio task inside the FastAPI process.
"""

import asyncio
import logging

from server.config import SOULS_DIR, AGENT_NAMES
from server.queue import get_next_task
from server.worker_pool import execute_task, get_active_count

logger = logging.getLogger("dispatcher")

# Cache loaded SOUL.md content
_soul_cache: dict[str, str] = {}


def load_soul(agent: str) -> str:
    """Load SOUL.md for an agent, with caching."""
    path = SOULS_DIR / f"{agent}.md"
    if path.exists():
        _soul_cache[agent] = path.read_text(encoding="utf-8")
    return _soul_cache.get(agent, f"You are the {agent} agent. Do your best work.")


def reload_souls():
    """Force reload all SOUL.md files."""
    _soul_cache.clear()
    for agent in AGENT_NAMES:
        load_soul(agent)


async def dispatcher_loop():
    """Main loop: poll queue, dispatch tasks to worker pool."""
    logger.info("Dispatcher started")
    reload_souls()

    while True:
        try:
            task = await get_next_task()
            if task is None:
                await asyncio.sleep(1)
                continue

            agent_name = task["agent"]
            soul = load_soul(agent_name)

            logger.info(f"Dispatching task #{task['id']} to {agent_name}")
            # Fire and forget — worker pool handles lifecycle
            asyncio.create_task(execute_task(task, soul))

        except Exception as e:
            logger.exception(f"Dispatcher error: {e}")
            await asyncio.sleep(5)
