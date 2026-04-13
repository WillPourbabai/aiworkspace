"""FastAPI application — the central hub for the AI Workstation."""

import asyncio
import logging
from contextlib import asynccontextmanager
from logging.handlers import RotatingFileHandler

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from server.config import HOST, PORT, LOG_DIR, PROJECT_ROOT
from server.database import init_db
from server.memory import init_memory
from server.dispatcher import dispatcher_loop
from server.queue import get_task_logs

from server.routes.tasks import router as tasks_router
from server.routes.projects import router as projects_router
from server.routes.agents import router as agents_router
from server.routes.chat import router as chat_router
from server.routes.settings import router as settings_router


def setup_logging():
    """Configure rotating file logs + console output."""
    fmt = logging.Formatter("%(asctime)s [%(name)s] %(levelname)s: %(message)s")

    # File handler with rotation (10MB per file, keep 5)
    fh = RotatingFileHandler(
        LOG_DIR / "workstation.log",
        maxBytes=10 * 1024 * 1024,
        backupCount=5,
    )
    fh.setFormatter(fmt)

    # Console handler
    ch = logging.StreamHandler()
    ch.setFormatter(fmt)

    root = logging.getLogger()
    root.setLevel(logging.INFO)
    root.addHandler(fh)
    root.addHandler(ch)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown lifecycle."""
    setup_logging()
    logger = logging.getLogger("main")
    logger.info("AI Workstation starting up...")

    # Initialize database and memory
    await init_db()
    init_memory()
    logger.info("Database and memory initialized")

    # Start the dispatcher loop
    dispatcher_task = asyncio.create_task(dispatcher_loop())
    logger.info("Dispatcher started")

    yield

    # Shutdown
    dispatcher_task.cancel()
    try:
        await dispatcher_task
    except asyncio.CancelledError:
        pass
    logger.info("AI Workstation shut down")


app = FastAPI(
    title="AI Workstation",
    description="Multi-agent AI workstation powered by Claude Code",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS for local dashboard
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API routes
app.include_router(tasks_router, prefix="/api")
app.include_router(projects_router, prefix="/api")
app.include_router(agents_router, prefix="/api")
app.include_router(chat_router, prefix="/api")
app.include_router(settings_router, prefix="/api")


# WebSocket for real-time log streaming
@app.websocket("/ws/logs/{task_id}")
async def websocket_logs(websocket: WebSocket, task_id: int):
    await websocket.accept()
    last_log_id = 0
    try:
        while True:
            logs = await get_task_logs(task_id, limit=50)
            new_logs = [l for l in logs if l["id"] > last_log_id]
            for log in sorted(new_logs, key=lambda x: x["id"]):
                await websocket.send_json(log)
                last_log_id = log["id"]
            await asyncio.sleep(1)
    except WebSocketDisconnect:
        pass


# Health check
@app.get("/health")
async def health():
    return {"status": "ok", "service": "ai-workstation"}


# Serve built dashboard (production mode)
dashboard_dist = PROJECT_ROOT / "dashboard" / "dist"
if dashboard_dist.exists():
    from fastapi.responses import FileResponse

    # Serve static assets
    app.mount("/assets", StaticFiles(directory=str(dashboard_dist / "assets")), name="static")

    @app.middleware("http")
    async def serve_dashboard(request, call_next):
        """Serve dashboard for non-API routes (SPA fallback)."""
        response = await call_next(request)
        path = request.url.path
        # If the API returned 404 and it's not an API/WS/health route, serve dashboard
        if response.status_code == 404 and not path.startswith(("/api", "/ws", "/health", "/docs", "/openapi")):
            file_path = dashboard_dist / path.lstrip("/")
            if file_path.exists() and file_path.is_file():
                return FileResponse(str(file_path))
            return FileResponse(str(dashboard_dist / "index.html"))
        return response


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server.main:app", host=HOST, port=PORT, reload=True)
