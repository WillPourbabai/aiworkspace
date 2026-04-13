"""Unified chat endpoint used by bots and dashboard."""

from fastapi import APIRouter
from pydantic import BaseModel

from server.classifier import classify_and_dispatch

router = APIRouter(tags=["chat"])


class ChatMessage(BaseModel):
    message: str
    source: str = "dashboard"
    source_chat_id: str = ""
    project_id: int | None = None


@router.post("/chat")
async def chat(body: ChatMessage):
    """Receive a message, classify it, and dispatch to the right agent(s).

    Returns the created task(s) so the caller can poll for results.
    """
    result = await classify_and_dispatch(
        message=body.message,
        source=body.source,
        source_chat_id=body.source_chat_id,
        project_id=body.project_id,
    )
    return result
