"""Agent status and memory endpoints."""

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from server.config import AGENT_NAMES
from server.database import get_db
from server.memory import (
    search_memory, store_memory, clear_memory,
    delete_memory, get_memory_stats,
    search_project_memory,
)

router = APIRouter(prefix="/agents", tags=["agents"])


class MemoryCreate(BaseModel):
    content: str
    metadata: dict | None = None


def _validate_agent(name: str):
    if name not in AGENT_NAMES:
        raise HTTPException(404, f"Unknown agent: {name}")


@router.get("/status")
async def get_all_agent_status():
    async with get_db() as db:
        rows = await db.execute_fetchall("SELECT * FROM agent_state")
        return [dict(r) for r in rows]


@router.get("/{name}/status")
async def get_agent_status(name: str):
    _validate_agent(name)
    async with get_db() as db:
        rows = await db.execute_fetchall(
            "SELECT * FROM agent_state WHERE name = ?", (name,)
        )
        return dict(rows[0]) if rows else {"name": name, "status": "unknown"}


# --- Memory endpoints ---

@router.get("/{name}/memory")
async def search_agent_memory(
    name: str,
    query: str = Query(..., min_length=1),
    limit: int = Query(10, le=50),
):
    _validate_agent(name)
    return search_memory(name, query, limit)


@router.post("/{name}/memory")
async def add_agent_memory(name: str, body: MemoryCreate):
    _validate_agent(name)
    doc_id = store_memory(name, body.content, body.metadata)
    return {"id": doc_id}


@router.delete("/{name}/memory")
async def clear_agent_memory(name: str):
    _validate_agent(name)
    count = clear_memory(name)
    return {"cleared": count}


@router.delete("/{name}/memory/{memory_id}")
async def delete_agent_memory(name: str, memory_id: str):
    _validate_agent(name)
    deleted = delete_memory(name, memory_id)
    if not deleted:
        raise HTTPException(404, "Memory not found")
    return {"deleted": True}


@router.get("/{name}/memory/stats")
async def agent_memory_stats(name: str):
    _validate_agent(name)
    return get_memory_stats(name)


# --- Project memory ---

@router.get("/projects/{project_id}/memory")
async def search_project_mem(
    project_id: int,
    query: str = Query(..., min_length=1),
    limit: int = Query(10, le=50),
):
    return search_project_memory(query, project_id, limit)
