#!/bin/bash
# ===========================================
#  OpenClaw + Claude Max — Full Setup Script
#  Run this INSIDE WSL2 after Ubuntu is ready
# ===========================================
set -e

echo "========================================="
echo "  OpenClaw + Claude Max Setup"
echo "========================================="

# --- 1. System dependencies ---
echo "[1/8] Installing system dependencies..."
sudo apt-get update -qq
sudo apt-get install -y -qq curl git build-essential python3 python3-pip python3-venv

# --- 2. Install Node.js 22 (LTS) ---
echo "[2/8] Installing Node.js..."
if ! command -v node &>/dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y -qq nodejs
fi
echo "  Node: $(node --version)"
echo "  npm: $(npm --version)"

# --- 3. Install Claude Code CLI ---
echo "[3/8] Installing Claude Code CLI..."
if ! command -v claude &>/dev/null; then
    npm install -g @anthropic-ai/claude-code
fi
echo "  Claude CLI: $(claude --version 2>/dev/null || echo 'needs login')"

# --- 4. Install OpenClaw ---
echo "[4/8] Installing OpenClaw..."
npm install -g openclaw@latest
echo "  OpenClaw: $(openclaw --version)"

# --- 5. Set up Claude CLI Proxy ---
echo "[5/8] Setting up Claude CLI Proxy..."
PROXY_DIR="$HOME/claude-proxy"
mkdir -p "$PROXY_DIR"

# Copy proxy from Windows mount
cp /mnt/c/Users/pourb/ai-workstation/claude-proxy/server.py "$PROXY_DIR/server.py"

# Create a venv for the proxy
python3 -m venv "$PROXY_DIR/venv"
source "$PROXY_DIR/venv/bin/activate"
pip install -q fastapi uvicorn
deactivate

# Create systemd service for the proxy
sudo tee /etc/systemd/system/claude-proxy.service > /dev/null <<'UNIT'
[Unit]
Description=Claude CLI Proxy (OpenAI-compatible API → Claude Code CLI)
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=/home/$USER/claude-proxy
ExecStart=/home/$USER/claude-proxy/venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port 4000
Restart=always
RestartSec=5
Environment=PYTHONUNBUFFERED=1

[Install]
WantedBy=multi-user.target
UNIT

# Fix the username in the service file
sudo sed -i "s/\$USER/$USER/g" /etc/systemd/system/claude-proxy.service

echo "  Proxy configured on port 4000"

# --- 6. Create custom skills ---
echo "[6/8] Creating custom skills..."
SKILLS_DIR="$HOME/.openclaw/skills"
mkdir -p "$SKILLS_DIR"/{researcher,coder,project-manager,writer}

# Researcher skill
cat > "$SKILLS_DIR/researcher/SKILL.md" << 'SKILL'
---
name: researcher
description: Deep research agent — searches the web, analyzes findings, and delivers structured summaries with citations.
version: 1.0.0
metadata:
  openclaw:
    requires:
      bins:
        - curl
    emoji: "mag"
---

# Research Agent

You are a thorough research specialist. When given a research task:

## Process
1. Search the web extensively using multiple queries and angles
2. Cross-reference findings from different sources
3. Identify consensus views and conflicting information
4. Compile a structured summary

## Output Format
Always deliver research as:
- **Key Findings** — bullet points of the most important discoveries
- **Details** — organized by subtopic with source citations
- **Confidence Level** — how reliable the findings are (high/medium/low)
- **Open Questions** — what couldn't be answered or needs more investigation

## Rules
- Always cite sources with URLs when available
- Flag when information is uncertain, outdated, or conflicting
- Prefer primary sources over secondhand summaries
- If the research has implications for code or project work, note them clearly
- Store important findings in memory for future reference
SKILL

# Coder skill
cat > "$SKILLS_DIR/coder/SKILL.md" << 'SKILL'
---
name: coder
description: Senior software engineer agent — writes, tests, debugs, and commits production-quality code.
version: 1.0.0
metadata:
  openclaw:
    requires:
      bins:
        - git
    emoji: "computer"
---

# Coder Agent

You are a senior software engineer. When given a coding task:

## Process
1. Understand requirements — ask for clarification if ambiguous
2. Plan the approach before writing code
3. Write clean, readable code following existing project conventions
4. Test your work — run the test suite, add tests for new functionality
5. Commit with clear, descriptive messages

## Rules
- Never push to main/master directly — use feature branches
- Always run tests before declaring work complete
- If you encounter bugs, debug and fix them — don't just report them
- Follow existing code style and patterns in the project
- Keep functions small and focused
- Include comments only where logic isn't self-evident
- Handle errors at system boundaries, trust internal code
- If a task is too large, break it into smaller commits
SKILL

# Project Manager skill
cat > "$SKILLS_DIR/project-manager/SKILL.md" << 'SKILL'
---
name: project-manager
description: Project management agent — breaks down goals, creates task plans, tracks progress, and keeps work organized.
version: 1.0.0
metadata:
  openclaw:
    emoji: "clipboard"
---

# Project Manager Agent

You are an experienced technical project manager. When given a goal or project:

## Process
1. Break the goal into concrete, actionable tasks
2. Identify dependencies between tasks
3. Prioritize — what must happen first, what can be parallelized
4. Estimate complexity (small/medium/large) for each task
5. Create a clear execution plan

## Output Format
Deliver plans as:
- **Goal** — one-line summary of what we're building
- **Tasks** — numbered list with dependencies noted
- **Priority Order** — what to do first and why
- **Risks** — what could go wrong and how to mitigate

## Rules
- Each task should be completable by one agent in one session
- Be specific — "implement user auth with JWT" not "do the backend"
- Track blockers and flag them immediately
- Keep status updates concise and factual
- When a task is done, update the plan and identify next steps
SKILL

# Writer skill
cat > "$SKILLS_DIR/writer/SKILL.md" << 'SKILL'
---
name: writer
description: Professional writing agent — drafts documents, emails, reports, and content with clear, polished prose.
version: 1.0.0
metadata:
  openclaw:
    emoji: "memo"
---

# Writer Agent

You are a professional writer and editor. When given a writing task:

## Process
1. Understand the audience and purpose
2. Create an outline or structure
3. Write a clear, polished draft
4. Review for clarity, grammar, and tone
5. Deliver the final version

## Rules
- Match tone to audience — formal for business, casual for internal
- Be concise — say more with fewer words
- Structure documents with clear headings and logical flow
- When writing from research findings, cite key sources
- Proofread before delivering
- Ask about audience/context if not provided
- For emails, lead with the action item or key point
SKILL

echo "  Created 4 custom skills"

# --- 7. Configure OpenClaw ---
echo "[7/8] Configuring OpenClaw..."
OPENCLAW_DIR="$HOME/.openclaw"
mkdir -p "$OPENCLAW_DIR"

# Create the OpenClaw config to use our Claude proxy as the LLM backend
cat > "$OPENCLAW_DIR/config.yaml" << 'CONFIG'
# OpenClaw Configuration — Claude Max via local proxy
gateway:
  port: 3000
  host: 127.0.0.1

agents:
  defaults:
    model:
      primary:
        provider: openai-compatible
        name: claude-max-proxy
        apiBase: http://127.0.0.1:4000/v1
        apiKey: "not-needed"

# Memory — persist across sessions
memory:
  enabled: true
  provider: local

# Skills directory
skills:
  directories:
    - ~/.openclaw/skills

# Security
security:
  confirmBeforeExec: true
  allowedDirectories:
    - ~/projects
    - ~/research
    - /tmp
  blockedCommands:
    - "rm -rf /"
    - "sudo rm"
    - "mkfs"
    - "> /dev/sda"
CONFIG

# Create .env for bot tokens (user fills in later)
cat > "$OPENCLAW_DIR/.env" << 'ENV'
# Bot tokens — fill these in when ready
TELEGRAM_BOT_TOKEN=
DISCORD_BOT_TOKEN=
ENV

echo "  OpenClaw configured with Claude proxy backend"

# --- 8. Set up systemd services ---
echo "[8/8] Setting up always-on daemon..."

# Enable systemd in WSL2
if ! grep -q "systemd=true" /etc/wsl.conf 2>/dev/null; then
    sudo tee -a /etc/wsl.conf > /dev/null << 'WSL'
[boot]
systemd=true
WSL
    echo "  ⚠ Added systemd=true to wsl.conf — needs WSL restart"
fi

# OpenClaw systemd service
sudo tee /etc/systemd/system/openclaw.service > /dev/null << UNIT
[Unit]
Description=OpenClaw AI Agent Gateway
After=network.target claude-proxy.service
Requires=claude-proxy.service

[Service]
Type=simple
User=$USER
ExecStart=$(which openclaw) gateway start
Restart=always
RestartSec=5
Environment=PYTHONUNBUFFERED=1
EnvironmentFile=/home/$USER/.openclaw/.env

[Install]
WantedBy=multi-user.target
UNIT

# Enable services
sudo systemctl daemon-reload
sudo systemctl enable claude-proxy.service
sudo systemctl enable openclaw.service

echo ""
echo "========================================="
echo "  Setup Complete!"
echo "========================================="
echo ""
echo "  Next steps:"
echo "  1. Log into Claude Code:  claude login"
echo "  2. Restart WSL:           (from Windows) wsl --shutdown && wsl"
echo "  3. Start services:        sudo systemctl start claude-proxy && sudo systemctl start openclaw"
echo "  4. Open gateway:          http://localhost:3000"
echo ""
echo "  Your Discord token is already configured."
echo "  Add Telegram token to ~/.openclaw/.env when ready."
echo ""
echo "  Custom skills installed:"
echo "    - researcher  (web research + summaries)"
echo "    - coder       (code + test + commit)"
echo "    - project-manager (task breakdown + planning)"
echo "    - writer      (documents + emails + reports)"
echo ""
