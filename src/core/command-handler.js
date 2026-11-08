import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { logger } from "../services/logger.js";

const currentDirectory = dirname(fileURLToPath(import.meta.url));

export async function loadCommands(client) {
  const directoryPath = join(currentDirectory, "..", "commands");
  const entries = await readdir(directoryPath, { withFileTypes: true });
  client.commands = new Map();

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
    const filePath = join(directoryPath, entry.name);
    const command = await import(pathToFileURL(filePath).href);

    if (!command.data?.name || typeof command.execute !== "function") {
      logger.warn("Skipping invalid command module", { file: entry.name });
      continue;
    }
    if (client.commands.has(command.data.name)) {
      throw new Error(`Duplicate command name: ${command.data.name}`);
    }
    client.commands.set(command.data.name, command);
    logger.info("Command loaded", { command: command.data.name });
  }
}
