import { prisma } from "./database.js";
import { getGear, SLOTS } from "../data/gear.js";
import { upgradeCost, rollUpgrade, sellValue, MAX_UPGRADE, bonusOf, attributeLines, attackLabelOf } from "../systems/gear.js";
import { shopPrice, MAX_PURCHASE } from "../systems/loot.js";
import { getItem } from "../data/items.js";
import { grantLootWith } from "./economy-service.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code) => Object.assign(new Error(code), { code });
const SERIALIZABLE = { isolationLevel: "Serializable" };

async function playerOf(tx, ids) {
  const player = await tx.player.findUnique({ where: key(ids.guildId, ids.discordUserId) });
  if (!player) throw fail("NO_PLAYER");
  return player;
}
// "Force 12 (+5)" lines for the attributes the equipped pieces change, after the current transaction's changes.
async function attributesOf(tx, player) {
  return attributeLines(player, await tx.gear.findMany({ where: { playerId: player.id, slot: { not: null } } }));
}
// The piece id comes from the client (autocomplete can be bypassed): it must belong to this player.
async function pieceOf(tx, player, id) {
  const row = typeof id === "string" ? await tx.gear.findFirst({ where: { id, playerId: player.id } }) : null;
  const def = row && getGear(row.gearId);
  if (!def) throw fail("NO_SUCH_PIECE");
  return { row, def };
}

export async function listGear(ids) {
  const player = await prisma.player.findUnique({ where: key(ids.guildId, ids.discordUserId), include: { gear: true } });
  if (!player) throw fail("NO_PLAYER");
  const pieces = player.gear.map((row) => ({ ...row, def: getGear(row.gearId) })).filter((p) => p.def)
    .sort((a, b) => Number(Boolean(b.slot)) - Number(Boolean(a.slot)) || b.def.tier - a.def.tier);
  return { gold: player.gold, level: player.level, attackLabel: attackLabelOf(player.className), pieces };
}

// One conditional UPDATE checks and spends the gold atomically.
export async function buyGear({ gearId, quantity = 1, ...ids }) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PURCHASE) throw fail("INVALID_ITEM");
  const def = getGear(gearId);
  if (!def || def.enabled === false) throw fail("INVALID_ITEM"); // a disabled piece is no longer for sale
  const price = shopPrice(def.price) * quantity;
  return prisma.$transaction(async (tx) => {
    const player = await playerOf(tx, ids);
    const paid = await tx.player.updateMany({ where: { id: player.id, gold: { gte: price } }, data: { gold: { decrement: price } } });
    if (!paid.count) throw fail("NOT_ENOUGH_GOLD");
    await grantLootWith(tx, player.id, { gold: 0, items: [], gear: Array.from({ length: quantity }, () => ({ gearId: def.id, rarity: "COMMON" })) });
    return { def, quantity, cost: price, gold: player.gold - price };
  }, SERIALIZABLE);
}

// Swaps with whatever occupies the slot. The (playerId, slot) unique index guarantees one piece per slot.
export async function equipGear({ pieceId, ...ids }) {
  return prisma.$transaction(async (tx) => {
    const player = await playerOf(tx, ids);
    const { row, def } = await pieceOf(tx, player, pieceId);
    if (row.slot) throw fail("ALREADY_EQUIPPED");
    if (player.level < def.requiredLevel) throw fail("GEAR_LEVEL_TOO_LOW", { requiredLevel: def.requiredLevel });
    await tx.gear.updateMany({ where: { playerId: player.id, slot: def.slot }, data: { slot: null } });
    const { count } = await tx.gear.updateMany({ where: { id: row.id, slot: null }, data: { slot: def.slot } });
    if (!count) throw fail("ALREADY_EQUIPPED");
    return { def, rarity: row.rarity, upgrade: row.upgrade, attributes: await attributesOf(tx, player), attackLabel: attackLabelOf(player.className) };
  }, SERIALIZABLE);
}

export async function unequipGear({ slot, ...ids }) {
  if (!SLOTS.includes(slot)) throw fail("INVALID_SLOT");
  return prisma.$transaction(async (tx) => {
    const player = await playerOf(tx, ids);
    const { count } = await tx.gear.updateMany({ where: { playerId: player.id, slot }, data: { slot: null } });
    if (!count) throw fail("SLOT_EMPTY");
    return { attributes: await attributesOf(tx, player) };
  }, SERIALIZABLE);
}

// useCrystal burns one reinforcement crystal (win or lose) for +15 % chance; the stock decrement is conditional.
export async function upgradeGear({ pieceId, useCrystal = false, ...ids }) {
  return prisma.$transaction(async (tx) => {
    const player = await playerOf(tx, ids);
    const { row, def } = await pieceOf(tx, player, pieceId);
    const cost = upgradeCost(def, row.upgrade); // throws MAX_UPGRADE
    const paid = await tx.player.updateMany({ where: { id: player.id, gold: { gte: cost } }, data: { gold: { decrement: cost } } });
    if (!paid.count) throw fail("NOT_ENOUGH_GOLD");
    if (useCrystal) {
      const used = await tx.inventoryItem.updateMany({ where: { playerId: player.id, itemId: "CRYSTAL_UP", quantity: { gt: 0 } }, data: { quantity: { decrement: 1 } } });
      if (!used.count) throw fail("NO_CRYSTAL");
    }
    const success = rollUpgrade(row.upgrade, Math.random, useCrystal ? getItem("CRYSTAL_UP").upgradeBonus : 0);
    if (success) {
      const { count } = await tx.gear.updateMany({ where: { id: row.id, upgrade: row.upgrade }, data: { upgrade: { increment: 1 } } });
      if (!count) throw fail("STALE_PIECE");
    }
    const upgrade = row.upgrade + (success ? 1 : 0);
    return { success, def, rarity: row.rarity, upgrade, cost, gold: player.gold - cost, bonus: bonusOf(def, row.rarity, upgrade), attributes: await attributesOf(tx, player), attackLabel: attackLabelOf(player.className) };
  }, SERIALIZABLE);
}

// Only unequipped pieces can be sold; the delete is conditional so a piece can never be sold twice.
export async function sellGear({ pieceId, ...ids }) {
  return prisma.$transaction(async (tx) => {
    const player = await playerOf(tx, ids);
    const { row, def } = await pieceOf(tx, player, pieceId);
    if (row.slot) throw fail("PIECE_EQUIPPED");
    const { count } = await tx.gear.deleteMany({ where: { id: row.id, playerId: player.id, slot: null } });
    if (!count) throw fail("STALE_PIECE");
    const gold = sellValue(def, row.rarity);
    await tx.player.update({ where: { id: player.id }, data: { gold: { increment: gold } } });
    return { def, rarity: row.rarity, gold };
  }, SERIALIZABLE);
}

export { MAX_UPGRADE };
