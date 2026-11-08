import { Client, GatewayIntentBits } from "discord.js";
import { loadCommands } from "./core/command-handler.js";
import { loadEvents } from "./core/event-handler.js";
import { env } from "./config/env.js";
import { refreshContent } from "./services/content-service.js";
import { resumeAfterRestart } from "./services/combat-service.js";
import { logger } from "./services/logger.js";

export async function createBot() {
  const client = new Client({ intents: [GatewayIntentBits.Guilds], allowedMentions: { parse: [], repliedUser: false } }) // no mention unless a command asks for it;
  await refreshContent(); // administrator-created monsters and equipment
  const resumed = await resumeAfterRestart();
  if (resumed.count) logger.info("Open fights resumed after restart", { count: resumed.count });
  await loadCommands(client);
  await loadEvents(client);

  client.on("error", (error) => logger.error("Discord client error", {
    error: error.stack ?? String(error)
  }));
  await client.login(env.DISCORD_TOKEN);
  return client;
}
