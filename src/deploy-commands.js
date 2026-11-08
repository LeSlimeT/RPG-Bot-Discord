import { REST, Routes } from "discord.js";
import { env } from "./config/env.js";
import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const commandDir = join(here, "commands");
const entries = await readdir(commandDir, { withFileTypes: true });
const body = [];

for (const entry of entries) {
  if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
  const mod = await import(pathToFileURL(join(commandDir, entry.name)).href);
  if (mod.data?.toJSON) body.push(mod.data.toJSON());
}

const rest = new REST({ version: "10" }).setToken(env.DISCORD_TOKEN);
try {
  await rest.put(
    Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DISCORD_GUILD_ID),
    { body }
  );
  console.log(`Registered ${body.length} SYSTEM slash commands.`);
} catch (error) {
  console.error("Failed to register slash commands:", error);
  process.exitCode = 1;
}
