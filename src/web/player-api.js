// Read-only data for the player dashboard. Everything is about the logged-in player (the id comes from the session, never from the URL),
// and other players only appear as name/level/rank, never with their Discord id.
import { prisma } from "../services/database.js";
import { getPlayerProfile } from "../services/player-service.js";
import { getInventory } from "../services/economy-service.js";
import { listGear } from "../services/gear-service.js";
import { getQuestBoard } from "../services/quest-service.js";
import { getTowerLeaderboard } from "../services/tower-service.js";
import { currentHpOf, currentMpOf } from "../systems/health.js";
import { xpToNextLevel, MAX_LEVEL } from "../systems/progression.js";
import { getClass, getClassName } from "../data/classes.js";
import { getTalent, describeTalent, talentFactor } from "../data/talents.js";
import { describeItem } from "../data/items.js";
import { SLOT_LABEL } from "../data/gear.js";
import { gearBonus, attributeBonuses, bonusOf, describeBonus, pieceLabel, upgradeCost, upgradeChance, sellValue, MAX_UPGRADE } from "../systems/gear.js";
import { ATTACK_STAT } from "../systems/combat.js";
import { COUNTED } from "../commands/quests.js";

const fail = (code, status) => Object.assign(new Error(code), { code, status });
const TOP = { select: { characterName: true, level: true, rank: true, className: true, towerFloor: true, pvpWins: true, pvpLosses: true }, take: 10 };
const row = (p) => ({ name: p.characterName, level: p.level, rank: p.rank, class: getClassName(p.className), tower: p.towerFloor, wins: p.pvpWins, losses: p.pvpLosses });

export async function playerApi(guildId, discordUserId, path, isAdmin) {
  const ids = { guildId, discordUserId };
  const p = await getPlayerProfile(ids);
  if (!p) throw fail("NO_PLAYER", 404);

  if (path === "me") {
    const { pieces, attackLabel } = await listGear(ids);
    const stat = ATTACK_STAT[getClass(p.className)?.baseId] ?? "strength";
    const bonus = attributeBonuses(gearBonus(pieces.filter((g) => g.slot)), stat);
    const guild = p.hunterGuildId ? await prisma.hunterGuild.findUnique({ where: { id: p.hunterGuildId }, select: { name: true } }) : null;
    return { isAdmin, name: p.characterName, level: p.level, xp: p.experience, xpNext: p.level >= MAX_LEVEL ? null : xpToNextLevel(p.level), rank: p.rank, class: getClassName(p.className),
      hp: currentHpOf(p), maxHp: p.maxHp, mp: currentMpOf(p), maxMp: p.maxMp, gold: p.gold, points: p.unspentPoints, tower: p.towerFloor, wins: p.pvpWins, losses: p.pvpLosses, guild: guild?.name ?? null, since: p.createdAt,
      talent: getTalent(p.talentId) && { name: getTalent(p.talentId).name, lore: getTalent(p.talentId).lore, effects: describeTalent(getTalent(p.talentId)) },
      stats: Object.fromEntries(["strength", "agility", "intelligence", "vitality", "perception"].map((k) => { const f = talentFactor(p.talentId, k), b = bonus[k] ?? 0;
        return [k, { base: p[k], bonus: b, talent: Math.round((f - 1) * 100), total: Math.max(1, Math.round((p[k] + b) * f)) }]; })), attackLabel };
  }

  if (path === "inventory") {
    const { gold, items } = await getInventory(ids);
    return { gold, items: items.map(({ item, qty }) => ({ name: item.name, qty, text: describeItem(item) })) };
  }

  if (path === "gear") {
    const { pieces, attackLabel } = await listGear(ids);
    return pieces.map((g) => ({ label: pieceLabel(g.def, g.rarity, g.upgrade), slot: SLOT_LABEL[g.def.slot], equipped: Boolean(g.slot), requiredLevel: g.def.requiredLevel, bonus: describeBonus(bonusOf(g.def, g.rarity, g.upgrade), attackLabel),
      next: g.upgrade < MAX_UPGRADE ? { cost: upgradeCost(g.def, g.upgrade), chance: Math.round(upgradeChance(g.upgrade) * 100) } : null, sell: sellValue(g.def, g.rarity) }));
  }

  if (path === "quests") {
    const { entries, resetAt } = await getQuestBoard(ids);
    return { resetAt, quests: entries.filter((e) => e.visible).map((e) => ({ title: e.quest.title, description: e.quest.description, type: e.quest.type, hidden: Boolean(e.quest.hidden),
      state: e.claimed ? "claimed" : e.done ? "done" : "open", progress: COUNTED.has(e.quest.objective.kind) ? e.progress : null, target: e.target, xp: e.quest.xp, gold: e.quest.gold })) };
  }

  if (path === "ranking") {
    const where = { guildId };
    const [level, tower, pvp, total, aboveLevel, aboveTower, abovePvp] = await Promise.all([
      prisma.player.findMany({ where, orderBy: [{ level: "desc" }, { experience: "desc" }, { createdAt: "asc" }], ...TOP }),
      getTowerLeaderboard(guildId).then((rows) => rows.map((r) => ({ characterName: r.characterName, level: r.level, towerFloor: r.towerFloor }))),
      prisma.player.findMany({ where: { guildId, pvpWins: { gt: 0 } }, orderBy: [{ pvpWins: "desc" }, { pvpLosses: "asc" }], ...TOP }),
      prisma.player.count({ where }),
      prisma.player.count({ where: { guildId, OR: [{ level: { gt: p.level } }, { level: p.level, experience: { gt: p.experience } }] } }),
      p.towerFloor > 0 ? prisma.player.count({ where: { guildId, OR: [{ towerFloor: { gt: p.towerFloor } }, { towerFloor: p.towerFloor, level: { gt: p.level } }] } }) : null,
      p.pvpWins > 0 ? prisma.player.count({ where: { guildId, OR: [{ pvpWins: { gt: p.pvpWins } }, { pvpWins: p.pvpWins, pvpLosses: { lt: p.pvpLosses } }] } }) : null
    ]);
    // shortcut: ties on every sort key share a position, fine for a display; exact order only matters in the bot's own commands.
    return { total, me: { name: p.characterName, level: aboveLevel + 1, tower: aboveTower == null ? null : aboveTower + 1, pvp: abovePvp == null ? null : abovePvp + 1 },
      level: level.map(row), tower: tower.map((r) => ({ name: r.characterName, level: r.level, tower: r.towerFloor })), pvp: pvp.map(row) };
  }
  throw fail("NOT_FOUND", 404);
}
