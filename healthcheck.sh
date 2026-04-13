#!/bin/bash
# AI Workstation — Health Check
# Usage: ./healthcheck.sh

echo "========================================="
echo "  AI Workstation — Health Check"
echo "========================================="

PASS=0
FAIL=0
PORT="${PORT:-8000}"

check() {
    local name="$1"
    local result="$2"
    if [ "$result" = "ok" ]; then
        echo "  [✓] $name"
        PASS=$((PASS + 1))
    else
        echo "  [✗] $name — $result"
        FAIL=$((FAIL + 1))
    fi
}

# Check FastAPI server
SERVER_HEALTH=$(curl -s "http://localhost:$PORT/health" 2>/dev/null | grep -o '"ok"' && echo "ok" || echo "not responding")
check "FastAPI Server" "$SERVER_HEALTH"

# Check database
if [ -f "${DATA_DIR:-$HOME/ai-workstation-data}/workstation.db" ]; then
    check "SQLite Database" "ok"
else
    check "SQLite Database" "file not found"
fi

# Check Chroma directory
if [ -d "${DATA_DIR:-$HOME/ai-workstation-data}/chroma" ]; then
    check "ChromaDB Storage" "ok"
else
    check "ChromaDB Storage" "directory not found"
fi

# Check Claude Code CLI
if command -v claude &>/dev/null; then
    check "Claude Code CLI" "ok"
else
    check "Claude Code CLI" "not installed"
fi

# Check agent status via API
AGENTS=$(curl -s "http://localhost:$PORT/api/agents/status" 2>/dev/null)
if [ -n "$AGENTS" ] && echo "$AGENTS" | grep -q "classifier"; then
    check "Agent Registry" "ok"
else
    check "Agent Registry" "not responding"
fi

# Check bots (by process)
if pgrep -f "telegram_bot" >/dev/null 2>&1; then
    check "Telegram Bot" "ok"
else
    check "Telegram Bot" "not running"
fi

if pgrep -f "discord_bot" >/dev/null 2>&1; then
    check "Discord Bot" "ok"
else
    check "Discord Bot" "not running"
fi

echo ""
echo "========================================="
echo "  Results: $PASS passed, $FAIL failed"
echo "========================================="

[ "$FAIL" -eq 0 ] && exit 0 || exit 1
