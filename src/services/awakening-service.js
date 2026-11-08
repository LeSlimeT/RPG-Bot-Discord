import { prisma } from "./database.js";
import { recordQuestEvent } from "./quest-service.js";
import { EVOLUTION_LEVEL, MONARCH_LEVEL, getClass, getSkillTree } from "../data/classes.js";
import { rollAwakening, skillPointsTotal, checkLearn, freePoints, levelCost } from "../systems/awakening.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code, requiredLevel) => Object.assign(new Error(code), { code, requiredLevel });

// Conditional UPDATE on className:null makes the awakening one-shot even under double clicks.
export async function awaken({ guildId, discordUserId }) {
  const player = await prisma.player.findUnique({ where: key(guildId, discordUserId) });
  if (!player) throw fail("NO_PLAYER");
  if (player.className) throw fail("ALREADY_AWAKENED");
  const roll = rollAwakening();
  const { count } = await prisma.player.updateMany({
    where: { guildId, discordUserId, className: null },
    data: { className: roll.classId, talentId: roll.talentId }
  });
  if (!count) throw fail("ALREADY_AWAKENED");
  return { player, cls: getClass(roll.classId), roll };
}

export async function evolve({ guildId, discordUserId }) {
  const player = await prisma.player.findUnique({ where: key(guildId, discordUserId) });
  if (!player) throw fail("NO_PLAYER");
  const cls = getClass(player.className);
  if (!cls) throw fail("NOT_AWAKENED");
  if (!cls.evolvesTo) throw fail("ALREADY_EVOLVED");
  const needed = cls.tier === 1 ? EVOLUTION_LEVEL : MONARCH_LEVEL;
  if (player.level < needed) throw fail("LEVEL_TOO_LOW", needed);
  const { count } = await prisma.player.updateMany({
    where: { guildId, discordUserId, className: cls.id, level: { gte: needed } },
    data: { className: cls.evolvesTo }
  });
  if (!count) throw fail("ALREADY_EVOLVED");
  return { player, from: cls, to: getClass(cls.evolvesTo) };
}

export async function getSkillSheet({ guildId, discordUserId }) {
  const player = await prisma.player.findUnique({
    where: key(guildId, discordUserId), include: { skills: true }
  });
  if (!player) throw fail("NO_PLAYER");
  const cls = getClass(player.className);
  if (!cls) throw fail("NOT_AWAKENED");
  const current = Object.fromEntries(player.skills.map((s) => [s.skillId, s.level]));
  const tree = getSkillTree(cls.id);
  return { player, cls, tree, current, free: freePoints(player.level, current, tree) };
}

// Serializable: two simultaneous learns cannot both spend the last point.
export async function learnSkill({ guildId, discordUserId, slot }) {
  return prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({ where: key(guildId, discordUserId), include: { skills: true } });
    if (!player) throw fail("NO_PLAYER");
    const cls = getClass(player.className);
    if (!cls) throw fail("NOT_AWAKENED");
    const tree = getSkillTree(cls.id);
    const skill = tree[slot - 1];
    if (!skill) throw fail("INVALID_SLOT");
    const current = Object.fromEntries(player.skills.map((s) => [s.skillId, s.level]));
    const reason = checkLearn({ level: player.level, tier: cls.tier, skill, current, totalPoints: skillPointsTotal(player.level), tree });
    if (reason) throw fail(reason);
    const row = await tx.playerSkill.upsert({
      where: { playerId_skillId: { playerId: player.id, skillId: skill.id } },
      create: { playerId: player.id, skillId: skill.id, level: 1 },
      update: { level: { increment: 1 } }
    });
    await recordQuestEvent(tx, player.id, { kind: "LEARN_SKILL" });
    return { skill, level: row.level, cost: levelCost(skill, row.level) };
  }, { isolationLevel: "Serializable" });
}
