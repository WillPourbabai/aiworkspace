"""Central configuration for the AI Workstation."""

import os
from pathlib import Path

# Paths
PROJECT_ROOT = Path(__file__).parent.parent
DATA_DIR = Path(os.getenv("DATA_DIR", str(Path.home() / "ai-workstation-data")))
DB_PATH = DATA_DIR / "workstation.db"
CHROMA_DIR = DATA_DIR / "chroma"
BACKUP_DIR = DATA_DIR / "backups"
LOG_DIR = PROJECT_ROOT / "logs"
SOULS_DIR = PROJECT_ROOT / "server" / "souls"

# Ensure directories exist
for d in [DATA_DIR, CHROMA_DIR, BACKUP_DIR, LOG_DIR]:
    d.mkdir(parents=True, exist_ok=True)

# Worker pool
MAX_CONCURRENT_AGENTS = int(os.getenv("MAX_CONCURRENT_AGENTS", "3"))
AGENT_TIMEOUT_SECONDS = int(os.getenv("AGENT_TIMEOUT_SECONDS", "600"))

# Claude Code CLI — resolve full path on Windows so subprocess works without shell=True
def _resolve_claude_cmd():
    cmd = os.getenv("CLAUDE_CODE_CMD", "claude")
    if os.name == "nt" and not os.path.isabs(cmd):
        # Find the .cmd wrapper in PATH
        import shutil
        resolved = shutil.which(cmd) or shutil.which(f"{cmd}.cmd")
        if resolved:
            return resolved
    return cmd

CLAUDE_CODE_CMD = _resolve_claude_cmd()

# Server
HOST = os.getenv("HOST", "127.0.0.1")
PORT = int(os.getenv("PORT", "8000"))

# Bot tokens (set via .env or environment)
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
DISCORD_BOT_TOKEN = os.getenv("DISCORD_BOT_TOKEN", "")

# Allowed agent names
AGENT_NAMES = ["classifier", "researcher", "coder", "project_manager", "writer"]
