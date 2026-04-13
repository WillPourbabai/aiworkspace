"""Project CRUD endpoints."""

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from server.database import get_db

router = APIRouter(prefix="/projects", tags=["projects"])


class ProjectCreate(BaseModel):
    name: str
    description: str = ""
    repo_path: str = ""


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    repo_path: str | None = None
    status: str | None = None


@router.post("", response_model=dict)
async def create_project(body: ProjectCreate):
    async with get_db() as db:
        try:
            cursor = await db.execute(
                "INSERT INTO projects (name, description, repo_path) VALUES (?, ?, ?)",
                (body.name, body.description, body.repo_path),
            )
            await db.commit()
            return {"id": cursor.lastrowid, "name": body.name}
        except Exception:
            raise HTTPException(409, f"Project '{body.name}' already exists")


@router.get("")
async def list_projects(
    status: str | None = None,
    limit: int = Query(50, le=200),
):
    async with get_db() as db:
        if status:
            rows = await db.execute_fetchall(
                "SELECT * FROM projects WHERE status = ? ORDER BY updated_at DESC LIMIT ?",
                (status, limit),
            )
        else:
            rows = await db.execute_fetchall(
                "SELECT * FROM projects ORDER BY updated_at DESC LIMIT ?",
                (limit,),
            )
        return [dict(r) for r in rows]


@router.get("/{project_id}")
async def get_project(project_id: int):
    async with get_db() as db:
        rows = await db.execute_fetchall(
            "SELECT * FROM projects WHERE id = ?", (project_id,)
        )
        if not rows:
            raise HTTPException(404, "Project not found")
        project = dict(rows[0])

        # Include task counts by status
        counts = await db.execute_fetchall(
            "SELECT status, COUNT(*) as count FROM tasks WHERE project_id = ? GROUP BY status",
            (project_id,),
        )
        project["task_counts"] = {r["status"]: r["count"] for r in counts}
        return project


@router.patch("/{project_id}")
async def update_project(project_id: int, body: ProjectUpdate):
    async with get_db() as db:
        updates = []
        params = []
        for field in ["name", "description", "repo_path", "status"]:
            val = getattr(body, field)
            if val is not None:
                updates.append(f"{field} = ?")
                params.append(val)
        if not updates:
            raise HTTPException(400, "No fields to update")

        updates.append("updated_at = CURRENT_TIMESTAMP")
        params.append(project_id)
        await db.execute(
            f"UPDATE projects SET {', '.join(updates)} WHERE id = ?",
            params,
        )
        await db.commit()
        return {"id": project_id, "updated": True}
