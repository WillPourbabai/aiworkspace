"""SQLite database schema and connection management."""

import aiosqlite
from contextlib import asynccontextmanager

from server.config import DB_PATH

SCHEMA = """
-- Projects group related tasks together
CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT DEFAULT '',
    repo_path TEXT DEFAULT '',
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'archived', 'completed')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tasks are the core work unit
CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    agent TEXT NOT NULL CHECK (agent IN ('classifier', 'researcher', 'coder', 'project_manager', 'writer')),
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'queued', 'running', 'completed', 'failed', 'cancelled')),
    priority INTEGER DEFAULT 0,
    input TEXT NOT NULL,
    output TEXT DEFAULT '',
    error TEXT DEFAULT '',
    parent_task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    blocked_by_task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    source TEXT DEFAULT 'dashboard' CHECK (source IN ('dashboard', 'telegram', 'discord', 'auto')),
    source_chat_id TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP,
    completed_at TIMESTAMP
);

-- Log entries capture real-time agent output
CREATE TABLE IF NOT EXISTS log_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    level TEXT DEFAULT 'info' CHECK (level IN ('debug', 'info', 'warn', 'error')),
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Agent state tracks what each agent is doing right now
CREATE TABLE IF NOT EXISTS agent_state (
    name TEXT PRIMARY KEY CHECK (name IN ('classifier', 'researcher', 'coder', 'project_manager', 'writer')),
    status TEXT DEFAULT 'idle' CHECK (status IN ('idle', 'busy', 'error')),
    current_task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    last_active_at TIMESTAMP
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_agent ON tasks(agent);
CREATE INDEX IF NOT EXISTS idx_tasks_blocked ON tasks(blocked_by_task_id);
CREATE INDEX IF NOT EXISTS idx_logs_task ON log_entries(task_id);
"""

SEED_AGENTS = """
INSERT OR IGNORE INTO agent_state (name, status) VALUES
    ('classifier', 'idle'),
    ('researcher', 'idle'),
    ('coder', 'idle'),
    ('project_manager', 'idle'),
    ('writer', 'idle');
"""


@asynccontextmanager
async def get_db():
    """Get an async database connection with WAL mode for concurrent reads."""
    db = await aiosqlite.connect(str(DB_PATH))
    db.row_factory = aiosqlite.Row
    await db.execute("PRAGMA journal_mode=WAL")
    await db.execute("PRAGMA foreign_keys=ON")
    try:
        yield db
    finally:
        await db.close()


async def init_db():
    """Initialize the database schema and seed data."""
    async with get_db() as db:
        await db.executescript(SCHEMA)
        await db.executescript(SEED_AGENTS)
        await db.commit()
