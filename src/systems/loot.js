// Pure economy rules: loot rolls and shop purchases. No Discord, no database.
import { ITEMS, getItem } from "../data/items.js";
import { getGear } from "../data/gear.js";
import { rollGear, pieceLabel } from "./gear.js";
import { setting } from "../data/settings.js";

export const GOLD_RATE = 0.4; // gold = 40% of the XP a win pays
export const MAX_PURCHASE = 10;
// What the shop charges for a base price (administrators can scale every shop price).
export const shopPrice = (base) => Math.max(1, Math.round(base * setting("shop.price_mult")));
const fail = (code) => Object.assign(new Error(code), { code });

// boss: exam, dungeon final room, tower trial / guardian. Normal wins drop a minor potion now and then.
export function rollLoot({ xp, boss = false, level = 1 }, rng = Math.random) {
  const items = [];
  if (boss) {
    items.push({ id: "HP_M", qty: 1 });
    if (rng() < 0.25) items.push({ id: "HP_L", qty: 1 });
    if (rng() < setting("loot.crystal_boss")) items.push({ id: "CRYSTAL_UP", qty: 1 });
  } else if (rng() < 0.15) items.push({ id: "HP_S", qty: 1 });
  const piece = rollGear({ level, boss }, rng);
  return { gold: Math.max(1, Math.round(xp * setting("loot.gold_rate"))), items, gear: piece ? [piece] : [] };
}

// Merges several loots (e.g. quest claims) into one.
export function mergeLoot(loots) {
  const qty = new Map();
  for (const l of loots) for (const { id, qty: n } of l.items) qty.set(id, (qty.get(id) ?? 0) + n);
  return { gold: loots.reduce((s, l) => s + l.gold, 0), items: [...qty].map(([id, n]) => ({ id, qty: n })), gear: loots.flatMap((l) => l.gear ?? []) };
}

export const describeLoot = ({ gold, items, gear = [] }) => [
  `💰 +${gold} or`,
  ...items.map(({ id, qty }) => `${ITEMS[id].type === "CRYSTAL" ? "💎" : "🧪"} ${ITEMS[id].name} ×${qty}`),
  ...gear.map((g) => `⚔️ ${pieceLabel(getGear(g.gearId), g.rarity)}`)
];

// Validates a shop purchase (client input) and prices it.
export function priceOf(itemId, quantity) {
  const item = getItem(itemId);
  if (!item || !item.price) throw fail("INVALID_ITEM");
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PURCHASE) throw fail("INVALID_QUANTITY");
  return { item, cost: shopPrice(item.price) * quantity };
}
