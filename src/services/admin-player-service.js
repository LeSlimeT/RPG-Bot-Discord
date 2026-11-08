import { prisma } from "./database.js";
import { getClass } from "../data/classes.js";
import { getItem } from "../data/items.js";
import { getGear } from "../data/gear.js";
import { RARITIES } from "../systems/gear.js";
import { MAX_LEVEL, POINTS_PER_LEVEL } from "../systems/progression.js";
import { RANK_ORDER } from "../data/monsters.js";
import { PLAYER_DEFAULTS } from "./player-service.js";
import { grantLootWith } from "./economy-service.js";
import { isInRun } from "./combat-service.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code) => Object.assign(new Error(code), { code });
const SERIALIZABLE = { isolationLevel: "Serializable" };

async function find(tx, ids) {
  const p = await tx.player.findUnique({ where: key(ids.guildId, ids.discordUserId) });
  if (!p) throw fail("NO_PLAYER");
  return p;
}
const edit = (ids, work) => prisma.$transaction(async (tx) => work(tx, await find(tx, ids)), SERIALIZABLE);

export const getPlayerInfo = async (ids) => {
  const p = await prisma.player.findUnique({ where: key(ids.guildId, ids.discordUserId), include: { skills: true, inventory: true, gear: true } });
  if (!p) throw fail("NO_PLAYER");
  return p;
};

// Raising only: lowering a level cannot be undone cleanly (attributes were already spent), so that is what /reset is for.
export const setLevel = (ids, level) => edit(ids, async (tx, p) => {
  if (!Number.isInteger(level) || level > MAX_LEVEL || level <= p.level) throw fail("LEVEL_NOT_HIGHER");
  const { count } = await tx.player.updateMany({ where: { id: p.id, level: p.level }, data: { level, experience: 0, unspentPoints: { increment: (level - p.level) * POINTS_PER_LEVEL } } });
  if (!count) throw fail("STALE_PLAYER");
  return { name: p.characterName, from: p.level, to: level, points: (level - p.level) * POINTS_PER_LEVEL };
});

export const setRank = (ids, rank) => edit(ids, async (tx, p) => {
  if (!RANK_ORDER.includes(rank)) throw fail("INVALID_RANK");
  await tx.player.update({ where: { id: p.id }, data: { rank } });
  return { name: p.characterName, from: p.rank, to: rank };
});

// Changing to another base class drops the learned skills (they belong to the old tree); their points come back automatically.
export const setClass = (ids, classId) => edit(ids, async (tx, p) => {
  const cls = getClass(classId);
  if (!cls) throw fail("INVALID_CLASS");
  const sameBase = p.className && getClass(p.className)?.baseId === cls.baseId;
  if (!sameBase) await tx.playerSkill.deleteMany({ where: { playerId: p.id } });
  await tx.player.update({ where: { id: p.id }, data: { className: cls.id } });
  return { name: p.characterName, to: cls.name, skillsReset: !sameBase };
});

export const addGold = (ids, amount) => edit(ids, async (tx, p) => {
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 100_000_000) throw fail("INVALID_AMOUNT");
  const { count } = await tx.player.updateMany({ where: { id: p.id, ...(amount < 0 ? { gold: { gte: -amount } } : {}) }, data: { gold: { increment: amount } } });
  if (!count) throw fail("NOT_ENOUGH_GOLD");
  return { name: p.characterName, gold: p.gold + amount };
});

export const giveItem = (ids, itemId, qty) => edit(ids, async (tx, p) => {
  const item = getItem(itemId);
  if (!item || !Number.isInteger(qty) || qty < 1 || qty > 9999) throw fail("INVALID_ITEM");
  await grantLootWith(tx, p.id, { gold: 0, items: [{ id: item.id, qty }] });
  return { name: p.characterName, item: item.name, qty };
});

export const giveGear = (ids, gearId, rarity) => edit(ids, async (tx, p) => {
  const def = getGear(gearId);
  if (!def || !Object.hasOwn(RARITIES, rarity)) throw fail("INVALID_ITEM");
  await grantLootWith(tx, p.id, { gold: 0, items: [], gear: [{ gearId: def.id, rarity }] });
  return { name: p.characterName, piece: def.name, rarity: RARITIES[rarity].label };
});

// Back to a fresh level-1 character (name, guild membership and registration are kept). The full previous state is returned
// so the command can store it in the audit log and an administrator can restore it by hand if the reset was a mistake.
export async function resetPlayer(ids) {
  const before = await getPlayerInfo(ids);
  if (await isInRun(before.id)) throw fail("IN_RUN");
  await prisma.$transaction(async (tx) => {
    await tx.playerSkill.deleteMany({ where: { playerId: before.id } });
    await tx.inventoryItem.deleteMany({ where: { playerId: before.id } });
    await tx.gear.deleteMany({ where: { playerId: before.id } });
    await tx.playerQuest.deleteMany({ where: { playerId: before.id } });
    await tx.player.update({ where: { id: before.id }, data: { ...PLAYER_DEFAULTS, unspentPoints: 0, className: null, towerFloor: 0, gold: 0, hpAt: new Date(), mpAt: new Date(), talentId: null, pvpWins: 0, pvpLosses: 0 } });
  }, SERIALIZABLE);
  return JSON.parse(JSON.stringify(before));
}
