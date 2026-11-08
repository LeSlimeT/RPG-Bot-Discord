import "dotenv/config";
import { z } from "zod";
import { derivedSecret, defaultBaseUrl } from "../systems/web-session.js";

const envSchema = z.object({
  DISCORD_TOKEN: z.string().min(1),
  DISCORD_CLIENT_ID: z.string().min(1),
  DISCORD_GUILD_ID: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  // Admin/player web dashboard: enabled by DISCORD_CLIENT_SECRET alone. WEB_BASE_URL is the public address (https://...) when hosted;
  // WEB_SESSION_SECRET is optional (derived from the bot token when absent).
  DUNGEON_CATEGORY_ID: z.string().min(1).optional(), // category where dungeon channels are created (optional)
  DISCORD_CLIENT_SECRET: z.string().min(1).optional(),
  WEB_SESSION_SECRET: z.string().min(32).optional(),
  WEB_BASE_URL: z.url().optional(),
  WEB_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info")
});

// Hosting panels usually hand the port over as PORT.
const parsed = envSchema.safeParse({ ...process.env, WEB_PORT: process.env.WEB_PORT ?? process.env.PORT });
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}
export const env = parsed.data;
if (env.DISCORD_CLIENT_SECRET) {
  env.WEB_BASE_URL ??= defaultBaseUrl(env.WEB_PORT);
  env.WEB_SESSION_SECRET ??= derivedSecret(env.DISCORD_TOKEN);
}
