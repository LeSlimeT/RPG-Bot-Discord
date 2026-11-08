import { prisma } from "./database.js";
import { applyXp, STATS, STAT_BONUS } from "../systems/progression.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });

// Core of an XP grant; callers supply the transaction client so rewards can share one atomic unit.
export async function grantXpWith(tx, { guildId, discordUserId, amount }) {
  const player = await tx.player.findUnique({ where: key(guildId, discordUserId) });
  if (!player) return null;
  const result = applyXp(player, amount);
  const updated = await tx.player.update({
    where: { id: player.id },
    data: {
      level: result.level,
      experience: result.experience,
      unspentPoints: { increment: result.pointsGained }
    }
  });
  return { player: updated, ...result };
}

// Serializable: two simultaneous grants cannot overwrite each other (loser throws P2034).
export const grantXp = (args) =>
  prisma.$transaction((tx) => grantXpWith(tx, args), { isolationLevel: "Serializable" });

const fail = (code, message) => Object.assign(new Error(message), { code });

// One conditional UPDATE: the points check and the spend are atomic, so no double-spend.
export async function allocatePoints({ guildId, discordUserId, stat, amount }) {
  if (!Object.hasOwn(STATS, stat)) throw fail("INVALID_STAT", "Attribut inconnu.");
  if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
    throw fail("INVALID_AMOUNT", "Quantité invalide.");
  }
  const data = { [stat]: { increment: amount }, unspentPoints: { decrement: amount } };
  const { maxHp, maxMp } = STAT_BONUS[stat] ?? {};
  if (maxHp) Object.assign(data, { maxHp: { increment: maxHp * amount }, currentHp: { increment: maxHp * amount } });
  if (maxMp) Object.assign(data, { maxMp: { increment: maxMp * amount }, currentMp: { increment: maxMp * amount } });

  const { count } = await prisma.player.updateMany({
    where: { guildId, discordUserId, unspentPoints: { gte: amount } },
    data
  });
  const player = await prisma.player.findUnique({ where: key(guildId, discordUserId) });
  if (!player) throw fail("NO_PLAYER", "Aucun personnage.");
  if (!count) throw fail("NOT_ENOUGH_POINTS", "Pas assez de points à répartir.");
  return player;
}

export function getLeaderboard(guildId, limit = 10) {
  return prisma.player.findMany({
    where: { guildId },
    orderBy: [{ level: "desc" }, { experience: "desc" }, { createdAt: "asc" }],
    take: limit,
    select: { characterName: true, level: true, experience: true, rank: true }
  });
}
