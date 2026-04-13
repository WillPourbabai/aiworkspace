"""Discord bot — thin client that forwards messages to the dispatcher."""

import asyncio
import logging
import os
import sys

from dotenv import load_dotenv
import discord
from discord import app_commands

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv()

from bots.shared import send_chat, get_status, cancel_all_tasks, format_status, format_tasks

logger = logging.getLogger("discord_bot")

TOKEN = os.getenv("DISCORD_BOT_TOKEN", "")


class WorkstationBot(discord.Client):
    def __init__(self):
        intents = discord.Intents.default()
        intents.message_content = True
        super().__init__(intents=intents)
        self.tree = app_commands.CommandTree(self)

    async def setup_hook(self):
        """Register slash commands when the bot connects."""
        # Register commands
        @self.tree.command(name="research", description="Research a topic")
        async def research(interaction: discord.Interaction, topic: str):
            await dispatch_command(interaction, f"/research {topic}")

        @self.tree.command(name="code", description="Code a task")
        async def code(interaction: discord.Interaction, task: str):
            await dispatch_command(interaction, f"/code {task}")

        @self.tree.command(name="project", description="Plan a project")
        async def project(interaction: discord.Interaction, goal: str):
            await dispatch_command(interaction, f"/project {goal}")

        @self.tree.command(name="write", description="Write a document")
        async def write(interaction: discord.Interaction, task: str):
            await dispatch_command(interaction, f"/write {task}")

        @self.tree.command(name="status", description="Show agent status")
        async def status(interaction: discord.Interaction):
            agents = await get_status()
            await interaction.response.send_message(format_status(agents))

        @self.tree.command(name="stop", description="Cancel all running tasks")
        async def stop(interaction: discord.Interaction):
            result = await cancel_all_tasks()
            await interaction.response.send_message(
                f"Cancelled {result['cancelled']} task(s)."
            )

        await self.tree.sync()
        logger.info("Slash commands synced")

    async def on_ready(self):
        logger.info(f"Discord bot logged in as {self.user}")

    async def on_message(self, message: discord.Message):
        """Handle direct messages and mentions."""
        if message.author == self.user:
            return
        # Only respond to DMs or @mentions
        if not isinstance(message.channel, discord.DMChannel) and self.user not in message.mentions:
            return

        text = message.content.replace(f"<@{self.user.id}>", "").strip()
        if not text:
            return

        await message.reply("🔄 Processing...")

        result = await send_chat(
            message=text,
            source="discord",
            source_chat_id=str(message.channel.id),
        )

        if "error" in result:
            await message.reply(f"❌ {result['error']}")
        elif "message" in result:
            await message.reply(result["message"])
        elif "tasks" in result:
            await message.reply(
                f"✅ Dispatched:\n{format_tasks(result['tasks'])}\n\nUse /status to check progress."
            )


async def dispatch_command(interaction: discord.Interaction, message: str):
    """Dispatch a slash command to the workstation."""
    await interaction.response.defer()

    result = await send_chat(
        message=message,
        source="discord",
        source_chat_id=str(interaction.channel_id),
    )

    if "error" in result:
        await interaction.followup.send(f"❌ {result['error']}")
    elif "tasks" in result:
        await interaction.followup.send(
            f"✅ Dispatched:\n{format_tasks(result['tasks'])}\n\nUse /status to check progress."
        )


def main():
    if not TOKEN:
        logger.error("DISCORD_BOT_TOKEN not set. Exiting.")
        sys.exit(1)

    bot = WorkstationBot()
    logger.info("Discord bot starting...")
    bot.run(TOKEN)


if __name__ == "__main__":
    main()
