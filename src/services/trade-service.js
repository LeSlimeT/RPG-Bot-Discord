import { prisma } from "./database.js";
import { getItem } from "../data/items.js";
import { getGear } from "../data/gear.js";
import { pieceLabel } from "../systems/gear.js";
import { grantLootWith } from "./economy-service.js";
import { isInRun } from "./combat-service.js";
import { parseRef } from "../systems/trade.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code) => Object.assign(new Error(code), { code });
const SERIALIZABLE = { isolationLevel: "Serializable" };

// What the seller can put up: potions and crystals in stock, or an unequipped piece. Returns what the offer needs.
export async function prepareOffer({ guildId, sellerId, ref, qty }) {
  const parsed = parseRef(ref);
  if (!parsed) throw fail("NO_SUCH_OBJECT");
  const seller = await prisma.player.findUnique({ where: key(guildId, sellerId) });
  if (!seller) throw fail("NO_PLAYER");
  if (parsed.kind === "item") {
    const item = getItem(parsed.id);
    const row = item && await prisma.inventoryItem.findUnique({ where: { playerId_itemId: { playerId: seller.id, itemId: item.id } } });
    if (!row || row.quantity < qty) throw fail("NO_SUCH_OBJECT");
    return { kind: "item", refId: item.id, label: `${item.name} ×${qty}` };
  }
  const piece = await prisma.gear.findFirst({ where: { id: parsed.id, playerId: seller.id, slot: null } });
  const def = piece && getGear(piece.gearId);
  if (!def) throw fail("NO_SUCH_OBJECT");
  return { kind: "gear", refId: piece.id, label: pieceLabel(def, piece.rarity, piece.upgrade) };
}

// Everything is re-checked inside one serializable transaction: the seller still owns the goods
// (conditional update), the buyer still has the gold (conditional update). Any failure rolls it all back.
export async function settleTrade(offer) {
  const [seller, buyer] = await Promise.all([offer.sellerId, offer.buyerId].map((id) => prisma.player.findUnique({ where: key(offer.guildId, id) })));
  if (!seller || !buyer) throw fail("NO_PLAYER");
  if (await isInRun(seller.id) || await isInRun(buyer.id)) throw fail("IN_RUN");
  return prisma.$transaction(async (tx) => {
    if (offer.price) {
      const paid = await tx.player.updateMany({ where: { id: buyer.id, gold: { gte: offer.price } }, data: { gold: { decrement: offer.price } } });
      if (!paid.count) throw fail("NOT_ENOUGH_GOLD");
      await tx.player.update({ where: { id: seller.id }, data: { gold: { increment: offer.price } } });
    }
    if (offer.kind === "item") {
      const taken = await tx.inventoryItem.updateMany({ where: { playerId: seller.id, itemId: offer.refId, quantity: { gte: offer.qty } }, data: { quantity: { decrement: offer.qty } } });
      if (!taken.count) throw fail("GOODS_GONE");
      await grantLootWith(tx, buyer.id, { gold: 0, items: [{ id: offer.refId, qty: offer.qty }] });
    } else {
      const moved = await tx.gear.updateMany({ where: { id: offer.refId, playerId: seller.id, slot: null }, data: { playerId: buyer.id } });
      if (!moved.count) throw fail("GOODS_GONE");
    }
  }, SERIALIZABLE);
}

// Autocomplete source: what this player can offer.
export async function tradableOf({ guildId, discordUserId }) {
  const player = await prisma.player.findUnique({ where: key(guildId, discordUserId), include: { inventory: true, gear: true } });
  if (!player) return [];
  const items = player.inventory.filter((r) => r.quantity > 0 && getItem(r.itemId)).map((r) => ({ name: `${getItem(r.itemId).name} ×${r.quantity}`, value: `item:${r.itemId}` }));
  const gear = player.gear.filter((g) => !g.slot && getGear(g.gearId)).map((g) => ({ name: pieceLabel(getGear(g.gearId), g.rarity, g.upgrade), value: `gear:${g.id}` }));
  return [...items, ...gear];
}
