// A dungeon run gets its own private text channel, created at launch and deleted at the end. The run id is written in the channel topic,
// so the sweep below can find and clean channels even after a restart (nothing is stored in memory or in the database).
import { ChannelType, PermissionFlagsBits as P } from "discord.js";
import { env } from "../config/env.js";
import { prisma } from "./database.js";
import { logger } from "./logger.js";
import { RUN_IDLE_MS } from "./combat-service.js";

export const TOPIC_PREFIX = "SYSTEM:dungeon:";
const DELETE_DELAY_MS = 60_000, SWEEP_EVERY_MS = 10 * 60_000;
export const isDungeonChannel = (channel) => Boolean(channel?.topic?.startsWith(TOPIC_PREFIX));

const slug = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "donjon";

// Creates the channel (or finds the one of a resumed run) and sends `payload` in it. Returns { channel, existing } or null when the bot
// cannot create channels (missing permission, channel limit): the caller then keeps its normal in-place flow.
export async function openDungeonChannel(guild, { view, userIds, payload }) {
  try {
    const session = await prisma.combatSession.findUnique({ where: { id: view.sessionId }, select: { dungeonRunId: true } });
    if (!session?.dungeonRunId) return null;
    const topic = `${TOPIC_PREFIX}${session.dungeonRunId}`;
    const found = (await guild.channels.fetch()).find((c) => c?.topic === topic);
    if (found) return { channel: found, existing: true };
    const allow = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory];
    const channel = await guild.channels.create({
      name: `donjon-${slug(view.dungeon.name)}`, type: ChannelType.GuildText, topic, parent: env.DUNGEON_CATEGORY_ID ?? undefined,
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
        { id: guild.client.user.id, allow: [...allow, P.ManageChannels] },
        ...userIds.map((id) => ({ id, allow }))
      ],
      reason: "Donjon SYSTEM"
    });
    await channel.send({ ...payload, content: `🏰 ${userIds.map((id) => `<@${id}>`).join(" ")} — bienvenue dans **${view.dungeon.name}**.`, allowedMentions: { users: userIds } });
    return { channel, existing: false };
  } catch (error) {
    logger.warn("Dungeon channel not created, the fight stays in the message", { error: String(error?.message ?? error) });
    return null;
  }
}

// What to tell the player once the channel exists.
export const channelNotice = ({ channel, existing }) => (existing ? `🏰 Ton donjon est déjà ouvert : ${channel}.` : `🏰 Ton donjon t'attend dans ${channel}.`);

// After the last message of a run: warn, wait a minute so everyone can read the result, then delete (only channels this bot created).
export function closeDungeonChannel(channel) {
  if (!isDungeonChannel(channel)) return;
  channel.send("🧹 Ce salon sera supprimé dans 1 minute.").catch(() => {});
  setTimeout(() => channel.delete("Donjon terminé").catch(() => {}), DELETE_DELAY_MS).unref();
}

// Safety net (startup, then every 10 minutes): delete the channel of any run that is over, and end runs idle for too long.
export async function sweepDungeonChannels(client) {
  for (const guild of client.guilds.cache.values()) {
    try {
      for (const channel of (await guild.channels.fetch()).values()) {
        if (!isDungeonChannel(channel)) continue;
        const run = await prisma.dungeonRun.findUnique({ where: { id: channel.topic.slice(TOPIC_PREFIX.length) }, include: { sessions: { orderBy: { updatedAt: "desc" }, take: 1 } } });
        const last = run?.sessions[0]?.updatedAt ?? run?.updatedAt;
        const idle = run && last && Date.now() - last.getTime() >= RUN_IDLE_MS;
        if (run?.status === "ACTIVE" && !idle) continue;
        if (idle && run.status === "ACTIVE") {
          await prisma.dungeonRun.updateMany({ where: { id: run.id, status: "ACTIVE" }, data: { status: "EXPIRED" } });
          await prisma.combatSession.updateMany({ where: { dungeonRunId: run.id, status: "ACTIVE" }, data: { status: "EXPIRED" } });
        }
        await channel.delete("Donjon terminé ou inactif");
      }
    } catch (error) {
      logger.warn("Dungeon channel sweep failed", { guildId: guild.id, error: String(error?.message ?? error) });
    }
  }
}

export function startDungeonSweeper(client) {
  sweepDungeonChannels(client);
  setInterval(() => sweepDungeonChannels(client), SWEEP_EVERY_MS).unref();
}
