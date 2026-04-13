"""Task CRUD endpoints."""

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from server.database import get_db
from server.queue import enqueue_task, cancel_task, get_task, get_task_logs
from server.worker_pool import cancel_running_task

router = APIRouter(prefix="/tasks", tags=["tasks"])


class TaskCreate(BaseModel):
    agent: str
    input: str
    project_id: int | None = None
    priority: int = 0
    source: str = "dashboard"


class TaskOut(BaseModel):
    id: int
    project_id: int | None
    agent: str
    status: str
    priority: int
    input: str
    output: str
    error: str
    source: str
    created_at: str
    started_at: str | None
    completed_at: str | None


@router.post("", response_model=dict)
async def create_task(body: TaskCreate):
    task_id = await enqueue_task(
        agent=body.agent,
        input_text=body.input,
        project_id=body.project_id,
        source=body.source,
        priority=body.priority,
    )
    return {"id": task_id, "status": "pending"}


@router.get("")
async def list_tasks(
    status: str | None = None,
    agent: str | None = None,
    project_id: int | None = None,
    limit: int = Query(50, le=200),
    offset: int = Query(0, ge=0),
):
    async with get_db() as db:
        conditions = []
        params = []
        if status:
            conditions.append("status = ?")
            params.append(status)
        if agent:
            conditions.append("agent = ?")
            params.append(agent)
        if project_id is not None:
            conditions.append("project_id = ?")
            params.append(project_id)

        where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
        rows = await db.execute_fetchall(
            f"SELECT * FROM tasks {where} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            (*params, limit, offset),
        )
        return [dict(r) for r in rows]


@router.get("/{task_id}")
async def get_task_detail(task_id: int):
    task = await get_task(task_id)
    if not task:
        raise HTTPException(404, "Task not found")
    logs = await get_task_logs(task_id)
    return {**task, "logs": logs}


@router.post("/{task_id}/cancel")
async def cancel_task_endpoint(task_id: int):
    task = await get_task(task_id)
    if not task:
        raise HTTPException(404, "Task not found")
    # Kill subprocess if running
    if task["status"] == "running":
        await cancel_running_task(task_id)
    cancelled = await cancel_task(task_id)
    if not cancelled:
        raise HTTPException(400, f"Cannot cancel task in status '{task['status']}'")
    return {"id": task_id, "status": "cancelled"}
