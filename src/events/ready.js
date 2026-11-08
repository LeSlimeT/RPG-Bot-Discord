import { Events } from "discord.js";
import { logger } from "../services/logger.js";
import { startDungeonSweeper } from "../services/dungeon-channel.js";
import { checkDatabase, ensureGuild, disconnectDatabase } from "../services/database.js";

export const name = Events.ClientReady;
export const once = true;

export async function execute(client) {
  try {
    await checkDatabase();
    logger.info("Database connection verified.");

    for (const guild of client.guilds.cache.values()) {
      await ensureGuild(guild);
    }

    startDungeonSweeper(client);
    logger.info("SYSTEM is online.", {
      bot: client.user.tag,
      guildCount: client.guilds.cache.size
    });
  } catch (error) {
    logger.error("SYSTEM startup verification failed", {
      error: error instanceof Error ? error.stack : String(error)
    });

    client.destroy();
    await disconnectDatabase().catch((disconnectError) => {
      logger.error("Database disconnect after startup failure failed", {
        error: String(disconnectError)
      });
    });
    process.exitCode = 1;
  }
}
