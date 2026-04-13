"""Telegram bot — thin client that forwards messages to the dispatcher."""

import asyncio
import logging
import os
import sys

from dotenv import load_dotenv
from telegram import Update, BotCommand
from telegram.ext import Application, CommandHandler, MessageHandler, ContextTypes, filters

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv()

from bots.shared import send_chat, get_status, cancel_all_tasks, format_status, format_tasks

logger = logging.getLogger("telegram_bot")

TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text(
        "🤖 AI Workstation connected.\n\n"
        "Commands:\n"
        "/research <topic> — Research something\n"
        "/code <task> — Code something\n"
        "/project <goal> — Plan a project\n"
        "/write <task> — Write a document\n"
        "/status — See agent status\n"
        "/stop — Cancel all running tasks\n\n"
        "Or just send me a message and I'll figure out what to do."
    )


async def status_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE):
    agents = await get_status()
    await update.message.reply_text(format_status(agents), parse_mode="Markdown")


async def stop_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE):
    result = await cancel_all_tasks()
    await update.message.reply_text(f"Cancelled {result['cancelled']} task(s).")


async def handle_message(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle any text message — forward to dispatcher."""
    message = update.message.text
    chat_id = str(update.effective_chat.id)

    await update.message.reply_text("🔄 Processing...")

    result = await send_chat(
        message=message,
        source="telegram",
        source_chat_id=chat_id,
    )

    if "error" in result:
        await update.message.reply_text(f"❌ {result['error']}")
    elif "message" in result:
        await update.message.reply_text(result["message"])
    elif "tasks" in result:
        await update.message.reply_text(
            f"✅ Dispatched:\n{format_tasks(result['tasks'])}\n\nUse /status to check progress.",
            parse_mode="Markdown",
        )


async def poll_task_completion(update: Update, task_id: int):
    """Poll a task until it completes and send the result."""
    from bots.shared import get_task
    for _ in range(120):  # 10 minutes max
        await asyncio.sleep(5)
        task = await get_task(task_id)
        if task["status"] in ("completed", "failed", "cancelled"):
            if task["status"] == "completed":
                output = task["output"][:3000]  # Telegram message limit
                await update.message.reply_text(f"✅ Task #{task_id} complete:\n\n{output}")
            elif task["status"] == "failed":
                await update.message.reply_text(f"❌ Task #{task_id} failed:\n{task['error'][:1000]}")
            else:
                await update.message.reply_text(f"⚪ Task #{task_id} was cancelled.")
            return
    await update.message.reply_text(f"⏱ Task #{task_id} is still running. Use /status to check.")


def main():
    if not TOKEN:
        logger.error("TELEGRAM_BOT_TOKEN not set. Exiting.")
        sys.exit(1)

    app = Application.builder().token(TOKEN).build()

    # Register commands
    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("status", status_cmd))
    app.add_handler(CommandHandler("stop", stop_cmd))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_message))

    logger.info("Telegram bot starting...")
    app.run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
