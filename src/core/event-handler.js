import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { logger } from "../services/logger.js";

const currentDirectory = dirname(fileURLToPath(import.meta.url));

export async function loadEvents(client) {
  const directoryPath = join(currentDirectory, "..", "events");
  const entries = await readdir(directoryPath, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
    const filePath = join(directoryPath, entry.name);
    const event = await import(pathToFileURL(filePath).href);

    if (!event.name || typeof event.execute !== "function") {
      logger.warn("Skipping invalid event module", { file: entry.name });
      continue;
    }
    if (event.once) client.once(event.name, (...args) => event.execute(...args, client));
    else client.on(event.name, (...args) => event.execute(...args, client));
    logger.info("Event loaded", { event: event.name });
  }
}
