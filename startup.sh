#!/bin/bash
# AI Workstation — One-command startup script
# Usage: ./startup.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo "========================================="
echo "  AI Workstation — Starting Up"
echo "========================================="

# Load environment
if [ -f .env ]; then
    export $(grep -v '^#' .env | xargs)
    echo "[✓] Environment loaded"
else
    echo "[!] No .env file found. Copy .env.example to .env and configure it."
    exit 1
fi

# Ensure data directory exists
DATA_DIR="${DATA_DIR:-$HOME/ai-workstation-data}"
mkdir -p "$DATA_DIR"/{chroma,backups}
echo "[✓] Data directory: $DATA_DIR"

# Find the right Python (3.12 where deps are installed, or fall back)
PYTHON=""
for candidate in "$HOME/AppData/Local/Programs/Python/Python312/python.exe" python3 python; do
    if [ -x "$candidate" ] || command -v "$candidate" &>/dev/null; then
        if "$candidate" -c "import fastapi" 2>/dev/null; then
            PYTHON="$candidate"
            break
        fi
    fi
done
if [ -z "$PYTHON" ]; then
    echo "[✗] No Python with fastapi found. Run: pip install -r requirements.txt"
    exit 1
fi
PIP="$PYTHON -m pip"
echo "[✓] Python: $($PYTHON --version) ($PYTHON)"

# Check Claude Code
if ! command -v claude &>/dev/null; then
    echo "[✗] Claude Code CLI not found. Install it first."
    exit 1
fi
echo "[✓] Claude Code CLI found"

# Install/update Python dependencies
echo "[...] Installing Python dependencies..."
$PIP install -q -r requirements.txt
echo "[✓] Dependencies installed"

# Start the server using supervisor if available, otherwise directly
if command -v supervisord &>/dev/null; then
    echo "[...] Starting via supervisor..."
    supervisord -c supervisord.conf
    echo "[✓] Supervisor started"
else
    echo "[...] Starting FastAPI server directly..."
    $PYTHON -m uvicorn server.main:app --host ${HOST:-127.0.0.1} --port ${PORT:-8000} &
    echo "[✓] Server started (PID: $!)"

    # Start bots if tokens are configured
    if [ -n "$TELEGRAM_BOT_TOKEN" ]; then
        $PYTHON -m bots.telegram_bot &
        echo "[✓] Telegram bot started (PID: $!)"
    else
        echo "[~] Telegram bot skipped (no token)"
    fi

    if [ -n "$DISCORD_BOT_TOKEN" ]; then
        $PYTHON -m bots.discord_bot &
        echo "[✓] Discord bot started (PID: $!)"
    else
        echo "[~] Discord bot skipped (no token)"
    fi
fi

echo ""
echo "========================================="
echo "  AI Workstation is running!"
echo "  Dashboard: http://localhost:${PORT:-8000}"
echo "  API docs:  http://localhost:${PORT:-8000}/docs"
echo "========================================="
