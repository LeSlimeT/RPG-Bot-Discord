import { prisma } from "./database.js";
import { GUILD_MAX, CREATE_COST, MISSION_REWARD, validName, weekKey, missionTarget, missionStatus } from "../systems/guild.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code) => Object.assign(new Error(code), { code });
const SERIALIZABLE = { isolationLevel: "Serializable" };
const byName = (guildId, name) => ({ guildId, name: { equals: name.trim(), mode: "insensitive" } });

async function playerOf(tx, ids) {
  const player = await tx.player.findUnique({ where: key(ids.guildId, ids.discordUserId) });
  if (!player) throw fail("NO_PLAYER");
  return player;
}

export async function createGuild({ name, ...ids }) {
  if (!validName(name)) throw fail("INVALID_NAME");
  try {
    return await prisma.$transaction(async (tx) => {
      const player = await playerOf(tx, ids);
      if (player.hunterGuildId) throw fail("ALREADY_IN_GUILD");
      if (await tx.hunterGuild.findFirst({ where: byName(ids.guildId, name) })) throw fail("NAME_TAKEN");
      const paid = await tx.player.updateMany({ where: { id: player.id, gold: { gte: CREATE_COST } }, data: { gold: { decrement: CREATE_COST } } });
      if (!paid.count) throw fail("NOT_ENOUGH_GOLD");
      const guild = await tx.hunterGuild.create({ data: { guildId: ids.guildId, name: name.trim(), leaderId: player.id, missionKey: weekKey() } });
      await tx.player.update({ where: { id: player.id }, data: { hunterGuildId: guild.id } });
      return { name: guild.name, gold: player.gold - CREATE_COST };
    }, SERIALIZABLE);
  } catch (error) {
    if (error?.code === "P2002") throw fail("NAME_TAKEN"); // two creations of the same name raced
    throw error;
  }
}

// The guild is open: anyone not in a guild can join until it is full.
export async function joinGuild({ name, ...ids }) {
  return prisma.$transaction(async (tx) => {
    const player = await playerOf(tx, ids);
    if (player.hunterGuildId) throw fail("ALREADY_IN_GUILD");
    const guild = typeof name === "string" ? await tx.hunterGuild.findFirst({ where: byName(ids.guildId, name) }) : null;
    if (!guild) throw fail("GUILD_NOT_FOUND");
    if (await tx.player.count({ where: { hunterGuildId: guild.id } }) >= GUILD_MAX) throw fail("GUILD_FULL");
    const { count } = await tx.player.updateMany({ where: { id: player.id, hunterGuildId: null }, data: { hunterGuildId: guild.id } });
    if (!count) throw fail("ALREADY_IN_GUILD");
    return { name: guild.name };
  }, SERIALIZABLE);
}

// A leader who leaves hands the guild to its oldest member; the last member leaving deletes the guild.
export async function leaveGuild(ids) {
  return prisma.$transaction(async (tx) => {
    const player = await playerOf(tx, ids);
    if (!player.hunterGuildId) throw fail("NOT_IN_GUILD");
    const guild = await tx.hunterGuild.findUnique({ where: { id: player.hunterGuildId } });
    await tx.player.update({ where: { id: player.id }, data: { hunterGuildId: null } });
    if (guild.leaderId !== player.id) return { name: guild.name };
    const next = await tx.player.findFirst({ where: { hunterGuildId: guild.id }, orderBy: { createdAt: "asc" } });
    if (!next) { await tx.hunterGuild.delete({ where: { id: guild.id } }); return { name: guild.name, disbanded: true }; }
    await tx.hunterGuild.update({ where: { id: guild.id }, data: { leaderId: next.id } });
    return { name: guild.name, newLeader: next.characterName };
  }, SERIALIZABLE);
}

export async function kickMember({ targetDiscordId, ...ids }) {
  return prisma.$transaction(async (tx) => {
    const leader = await playerOf(tx, ids);
    const guild = leader.hunterGuildId && await tx.hunterGuild.findUnique({ where: { id: leader.hunterGuildId } });
    if (!guild) throw fail("NOT_IN_GUILD");
    if (guild.leaderId !== leader.id) throw fail("NOT_LEADER");
    const target = await tx.player.findUnique({ where: key(ids.guildId, targetDiscordId) });
    if (!target || target.id === leader.id || target.hunterGuildId !== guild.id) throw fail("NOT_A_MEMBER");
    const { count } = await tx.player.updateMany({ where: { id: target.id, hunterGuildId: guild.id }, data: { hunterGuildId: null } });
    if (!count) throw fail("NOT_A_MEMBER");
    return { name: target.characterName };
  }, SERIALIZABLE);
}

export async function getGuildInfo(ids) {
  const player = await playerOf(prisma, ids);
  if (!player.hunterGuildId) throw fail("NOT_IN_GUILD");
  const guild = await prisma.hunterGuild.findUnique({ where: { id: player.hunterGuildId }, include: { members: { orderBy: [{ level: "desc" }, { createdAt: "asc" }] } } });
  return { name: guild.name, leaderId: guild.leaderId, members: guild.members, mission: missionStatus(guild, guild.members.length) };
}

export async function listGuilds({ guildId }) {
  const guilds = await prisma.hunterGuild.findMany({ where: { guildId }, orderBy: [{ members: { _count: "desc" } }, { createdAt: "asc" }], take: 25, include: { _count: { select: { members: true } } } });
  const leaders = await prisma.player.findMany({ where: { id: { in: guilds.map((g) => g.leaderId) } }, select: { id: true, characterName: true } });
  const nameOf = new Map(leaders.map((l) => [l.id, l.characterName]));
  return guilds.map((g) => ({ name: g.name, members: g._count.members, leader: nameOf.get(g.leaderId) ?? "?" }));
}

// Called inside the transaction of the win that earned it (see recordQuestEvent). One conditional update claims the
// weekly reward, so it is paid once per week even if several members finish the mission at the same moment.
export async function recordGuildKill(tx, playerId) {
  const me = await tx.player.findUnique({ where: { id: playerId }, select: { hunterGuildId: true } });
  if (!me?.hunterGuildId) return;
  const guild = await tx.hunterGuild.findUnique({ where: { id: me.hunterGuildId }, include: { _count: { select: { members: true } } } });
  const week = weekKey();
  const { missionProgress } = await tx.hunterGuild.update({
    where: { id: guild.id },
    data: guild.missionKey === week ? { missionProgress: { increment: 1 } } : { missionKey: week, missionProgress: 1 }
  });
  if (missionProgress < missionTarget(guild._count.members) || guild.missionPaidKey === week) return;
  const claimed = await tx.hunterGuild.updateMany({ where: { id: guild.id, OR: [{ missionPaidKey: null }, { missionPaidKey: { not: week } }] }, data: { missionPaidKey: week } });
  if (claimed.count) await tx.player.updateMany({ where: { hunterGuildId: guild.id }, data: { gold: { increment: MISSION_REWARD } } });
}
