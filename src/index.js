import { createBot } from "./bot.js";
import { disconnectDatabase } from "./services/database.js";
import { startWeb } from "./web/server.js";
import { logger } from "./services/logger.js";

let client, web;
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("Shutdown signal received", { signal });
  if (client) client.destroy();
  web?.close();
  await disconnectDatabase().catch((error) =>
    logger.error("Database disconnect failed", { error: String(error) })
  );
  process.exit(process.exitCode ?? 0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection", {
    reason: reason instanceof Error ? reason.stack : String(reason)
  });
  // A stray rejection (e.g. an expired Discord interaction) must not take the whole bot down; real crashes are uncaught exceptions.
});
process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", { error: error.stack ?? String(error) });
  process.exitCode = 1;
  void shutdown("uncaughtException");
});

try {
  client = await createBot();
  web = startWeb(client);
} catch (error) {
  logger.error("Bot startup failed", { error: error.stack ?? String(error) });
  await disconnectDatabase().catch(() => {});
  process.exit(1);
}
