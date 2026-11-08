import { prisma } from "./database.js";
import { getItem, potionAmount } from "../data/items.js";
import { priceOf } from "../systems/loot.js";
import { currentHpOf, healed } from "../systems/health.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code) => Object.assign(new Error(code), { code });
const SERIALIZABLE = { isolationLevel: "Serializable" };

// Called inside the transaction of the action that earned it (win, quest claim), so loot and action commit together.
export async function grantLootWith(tx, playerId, { gold, items, gear = [] }) {
  if (gold) await tx.player.update({ where: { id: playerId }, data: { gold: { increment: gold } } });
  for (const { id, qty } of items) {
    await tx.inventoryItem.upsert({
      where: { playerId_itemId: { playerId, itemId: id } },
      create: { playerId, itemId: id, quantity: qty },
      update: { quantity: { increment: qty } }
    });
  }
  for (const g of gear) await tx.gear.create({ data: { playerId, gearId: g.gearId, rarity: g.rarity } });
}

export async function getInventory({ guildId, discordUserId }) {
  const player = await prisma.player.findUnique({ where: key(guildId, discordUserId), include: { inventory: true } });
  if (!player) throw fail("NO_PLAYER");
  const items = player.inventory.filter((r) => r.quantity > 0 && getItem(r.itemId)).map((r) => ({ item: getItem(r.itemId), qty: r.quantity }));
  return { gold: player.gold, items };
}

// One conditional UPDATE checks and spends the gold atomically: no double-spend, never negative.
export async function buyItem({ guildId, discordUserId, itemId, quantity }) {
  const { item, cost } = priceOf(itemId, quantity);
  return prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({ where: key(guildId, discordUserId) });
    if (!player) throw fail("NO_PLAYER");
    const paid = await tx.player.updateMany({ where: { id: player.id, gold: { gte: cost } }, data: { gold: { decrement: cost } } });
    if (!paid.count) throw fail("NOT_ENOUGH_GOLD");
    await grantLootWith(tx, player.id, { gold: 0, items: [{ id: item.id, qty: quantity }] });
    return { item, quantity, cost, gold: player.gold - cost };
  }, SERIALIZABLE);
}

// Out-of-combat potion: heals the stored HP (the Tower reads it). The stock decrement is conditional.
export async function usePotion({ guildId, discordUserId, itemId }) {
  const item = getItem(itemId);
  if (!item || item.type !== "POTION") throw fail("INVALID_ITEM");
  return prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({ where: key(guildId, discordUserId) });
    if (!player) throw fail("NO_PLAYER");
    const hp = currentHpOf(player);
    if (hp >= player.maxHp) throw fail("HP_FULL");
    const used = await tx.inventoryItem.updateMany({ where: { playerId: player.id, itemId: item.id, quantity: { gt: 0 } }, data: { quantity: { decrement: 1 } } });
    if (!used.count) throw fail("NO_POTION");
    const next = healed(hp, player.maxHp, potionAmount(item, player.maxHp));
    await tx.player.update({ where: { id: player.id }, data: { currentHp: next, hpAt: new Date() } });
    return { item, hp: next, maxHp: player.maxHp };
  }, SERIALIZABLE);
}
