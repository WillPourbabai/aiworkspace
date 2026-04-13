"""Local proxy that translates OpenAI-compatible API calls to Claude Code CLI.

OpenClaw and other tools think they're talking to an LLM API.
We spawn `claude --print` under the hood, covered by Claude Max plan.
"""

import asyncio
import json
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse

CLAUDE_CMD = "claude"

app = FastAPI(title="Claude CLI Proxy")


def build_prompt(messages: list[dict]) -> str:
    """Convert OpenAI-style messages array into a single prompt string."""
    parts = []
    for msg in messages:
        role = msg.get("role", "user")
        content = msg.get("content", "")
        if role == "system":
            parts.append(f"[System Instructions]\n{content}\n")
        elif role == "assistant":
            parts.append(f"[Previous Response]\n{content}\n")
        else:
            parts.append(content)
    return "\n\n".join(parts)


@app.post("/v1/chat/completions")
async def chat_completions(request: Request):
    """OpenAI-compatible chat completions endpoint."""
    body = await request.json()
    messages = body.get("messages", [])
    stream = body.get("stream", False)
    model = body.get("model", "claude-max-proxy")

    prompt = build_prompt(messages)

    if stream:
        return StreamingResponse(
            stream_response(prompt, model),
            media_type="text/event-stream",
        )

    # Non-streaming: run claude --print and return full response
    process = await asyncio.create_subprocess_exec(
        CLAUDE_CMD,
        "--print",
        "-p", prompt,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )

    try:
        stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=300)
    except asyncio.TimeoutError:
        process.kill()
        await process.wait()
        return {"error": "Claude CLI timed out after 300s"}

    output = stdout.decode("utf-8", errors="replace").strip()

    return {
        "id": f"chatcmpl-{uuid.uuid4().hex[:12]}",
        "object": "chat.completion",
        "created": int(time.time()),
        "model": model,
        "choices": [
            {
                "index": 0,
                "message": {"role": "assistant", "content": output},
                "finish_reason": "stop",
            }
        ],
        "usage": {
            "prompt_tokens": len(prompt.split()),
            "completion_tokens": len(output.split()),
            "total_tokens": len(prompt.split()) + len(output.split()),
        },
    }


async def stream_response(prompt: str, model: str):
    """Stream Claude CLI output as SSE events (OpenAI-compatible)."""
    chat_id = f"chatcmpl-{uuid.uuid4().hex[:12]}"

    process = await asyncio.create_subprocess_exec(
        CLAUDE_CMD,
        "--print",
        "-p", prompt,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )

    # Stream stdout line by line
    buffer = ""
    while True:
        chunk = await process.stdout.read(100)
        if not chunk:
            break
        text = chunk.decode("utf-8", errors="replace")
        buffer += text

        # Send each chunk as an SSE event
        event = {
            "id": chat_id,
            "object": "chat.completion.chunk",
            "created": int(time.time()),
            "model": model,
            "choices": [
                {
                    "index": 0,
                    "delta": {"content": text},
                    "finish_reason": None,
                }
            ],
        }
        yield f"data: {json.dumps(event)}\n\n"

    # Final event
    event = {
        "id": chat_id,
        "object": "chat.completion.chunk",
        "created": int(time.time()),
        "model": model,
        "choices": [
            {
                "index": 0,
                "delta": {},
                "finish_reason": "stop",
            }
        ],
    }
    yield f"data: {json.dumps(event)}\n\n"
    yield "data: [DONE]\n\n"

    await process.wait()


@app.get("/v1/models")
async def list_models():
    """Return available models (OpenClaw may query this)."""
    return {
        "object": "list",
        "data": [
            {
                "id": "claude-max-proxy",
                "object": "model",
                "created": int(time.time()),
                "owned_by": "local-proxy",
            }
        ],
    }


@app.get("/health")
async def health():
    return {"status": "ok", "service": "claude-cli-proxy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=4000)
