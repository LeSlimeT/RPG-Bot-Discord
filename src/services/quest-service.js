import { recordGuildKill } from "./guild-service.js";
import { prisma } from "./database.js";
import { grantXpWith } from "./progression-service.js";
import { grantLootWith } from "./economy-service.js";
import { mergeLoot } from "../systems/loot.js";
import { QUESTS } from "../data/quests.js";
import { evaluateBoard, planClaims, matchesEvent, isEventKind, periodKeyFor, nextResetAt, utcDayKey } from "../systems/quests.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code) => Object.assign(new Error(code), { code });
const loadRows = (db, playerId, now) =>
  db.playerQuest.findMany({ where: { playerId, periodKey: { in: [utcDayKey(now), "once"] } } });

// Called inside the transaction of the action that caused the event, so progress and action commit together.
// Progress is counted for every matching quest, even ones not yet visible (level gate): the board filters later.
export async function recordQuestEvent(tx, playerId, event, now = new Date()) {
  if (event.kind === "KILL") await recordGuildKill(tx, playerId); // also feeds the weekly guild mission
  for (const quest of QUESTS) {
    if (!isEventKind(quest.objective.kind) || !matchesEvent(quest.objective, event)) continue;
    const periodKey = periodKeyFor(quest, now);
    await tx.playerQuest.upsert({
      where: { playerId_questId_periodKey: { playerId, questId: quest.id, periodKey } },
      create: { playerId, questId: quest.id, periodKey, progress: 1 },
      update: { progress: { increment: 1 } }
    });
  }
}

export async function getQuestBoard({ guildId, discordUserId }) {
  const player = await prisma.player.findUnique({ where: key(guildId, discordUserId) });
  if (!player) throw fail("NO_PLAYER");
  const now = new Date();
  const rows = await loadRows(prisma, player.id, now);
  return { player, entries: evaluateBoard(QUESTS, { player, rows, now }), resetAt: nextResetAt(now) };
}

// Claims every completed quest at once. Serializable + "claimedAt IS NULL" guard: a quest pays only once.
export async function claimQuests({ guildId, discordUserId }) {
  return prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({ where: key(guildId, discordUserId) });
    if (!player) throw fail("NO_PLAYER");
    const now = new Date();
    const rows = await loadRows(tx, player.id, now);
    const plan = planClaims(QUESTS, { player, rows, now });
    if (!plan.length) throw fail("NOTHING_TO_CLAIM");

    for (const quest of plan) {
      const periodKey = periodKeyFor(quest, now);
      const row = rows.find((r) => r.questId === quest.id && r.periodKey === periodKey);
      if (row) {
        const { count } = await tx.playerQuest.updateMany({ where: { id: row.id, claimedAt: null }, data: { claimedAt: now } });
        if (!count) throw fail("ALREADY_CLAIMED");
      } else {
        await tx.playerQuest.create({ data: { playerId: player.id, questId: quest.id, periodKey, claimedAt: now } });
      }
    }
    const xp = plan.reduce((sum, q) => sum + q.xp, 0);
    const grant = await grantXpWith(tx, { guildId, discordUserId, amount: xp });
    const loot = mergeLoot(plan);
    await grantLootWith(tx, player.id, loot);
    return { quests: plan, xp, loot, level: grant.player.level, levelsGained: grant.levelsGained, pointsGained: grant.pointsGained };
  }, { isolationLevel: "Serializable" });
}
