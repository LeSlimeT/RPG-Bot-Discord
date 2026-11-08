// Pure equipment rules: bonuses, upgrades, selling and drops. No Discord, no database.
import { catalogue, SLOTS, getGear, tierForLevel } from "../data/gear.js";
import { getClass } from "../data/classes.js";
import { setting } from "../data/settings.js";
import { STATS } from "./progression.js";
import { ATTACK_STAT } from "./combat.js";

export const MAX_UPGRADE = 5;
export const RARITIES = Object.freeze({
  COMMON: { label: "Commun", mult: 1 },
  UNCOMMON: { label: "Inhabituel", mult: 1.2 },
  RARE: { label: "Rare", mult: 1.45 },
  EPIC: { label: "Épique", mult: 1.8 }
});
const fail = (code) => Object.assign(new Error(code), { code });

export const isRarity = (r) => Object.hasOwn(RARITIES, r);

// A piece's bonus in attribute points: catalogue value x rarity, plus a flat step per upgrade level
// (15% of the base value, at least +1) so every upgrade is visible even on small bonuses.
export function bonusOf(def, rarity, upgrade = 0) {
  const mult = RARITIES[rarity].mult;
  return Object.fromEntries(Object.entries(def.bonus).map(([k, v]) => [k, Math.round(v * mult) + upgrade * Math.max(1, Math.round(v * 0.15))]));
}

// rows: equipped pieces [{ gearId, rarity, upgrade }]. Unknown pieces are ignored rather than crashing a fight.
// attack applies to the wearer's class attack attribute; the others are plain attributes.
export function gearBonus(rows = []) {
  const total = { attack: 0, vitality: 0, perception: 0, agility: 0 };
  for (const r of rows) {
    const def = getGear(r.gearId);
    if (!def || !isRarity(r.rarity)) continue;
    for (const [k, v] of Object.entries(bonusOf(def, r.rarity, r.upgrade))) total[k] += v;
  }
  return total;
}

// The same bonus per real attribute for a given class attack attribute.
export function attributeBonuses(bonus, attackKey = "strength") {
  const out = { strength: 0, agility: bonus.agility ?? 0, intelligence: 0, vitality: bonus.vitality ?? 0, perception: bonus.perception ?? 0 };
  out[attackKey] += bonus.attack ?? 0;
  return out;
}

// Name of the attribute a weapon boosts for this class ("Force"), or undefined before awakening.
export const attackLabelOf = (className) => { const c = getClass(className); return c ? STATS[ATTACK_STAT[c.baseId]] : undefined; };

// "Force 12 (+5)" for every attribute the equipment changes (total includes the bonus).
export function attributeLines(player, equippedRows) {
  const key = ATTACK_STAT[getClass(player.className)?.baseId] ?? "strength";
  const bonuses = attributeBonuses(gearBonus(equippedRows), key);
  return Object.entries(STATS).filter(([k]) => bonuses[k] > 0).map(([k, label]) => `${label} ${player[k] + bonuses[k]} (+${bonuses[k]})`);
}

// Each upgrade costs 3x the previous one; the success chance drops with every level already reached.
export const UPGRADE_CHANCE = Object.freeze([0.9, 0.75, 0.6, 0.45, 0.3]);
const checkUpgrade = (upgrade) => { if (!Number.isInteger(upgrade) || upgrade < 0 || upgrade >= MAX_UPGRADE) throw fail("MAX_UPGRADE"); };
export const upgradeCost = (def, upgrade) => { checkUpgrade(upgrade); return Math.round(def.price * 0.5 * 3 ** upgrade); };
// boost: extra chance from a reinforcement crystal, never above 95 % so no upgrade is ever certain.
export const upgradeChance = (upgrade, boost = 0) => { checkUpgrade(upgrade); return Math.min(0.95, UPGRADE_CHANCE[upgrade] + boost); };
// A failed attempt costs the gold but never lowers or destroys the piece.
export const rollUpgrade = (upgrade, rng = Math.random, boost = 0) => rng() < upgradeChance(upgrade, boost);
// Upgrades add nothing to the resale value, so buy -> upgrade -> sell can never turn a profit.
export const sellValue = (def, rarity) => Math.round(def.price * 0.4 * RARITIES[rarity].mult);

// attackLabel: the wearer's attack attribute when known, otherwise a generic wording (shop).
export function describeBonus(bonus, attackLabel = "attribut d'attaque") {
  const parts = [];
  if (bonus.attack) parts.push(`+${bonus.attack} ${attackLabel}`);
  if (bonus.vitality) parts.push(`+${bonus.vitality} Vitalité`);
  if (bonus.perception) parts.push(`+${bonus.perception} Perception`);
  if (bonus.agility) parts.push(`+${bonus.agility} Agilité`);
  return parts.join(", ");
}
export const pieceLabel = (def, rarity, upgrade = 0) => `${def.name} [${RARITIES[rarity].label}]${upgrade ? ` +${upgrade}` : ""}`;

// Drop roll: bosses drop a piece 25% of the time (uncommon to epic), ordinary wins 3% of the time (common).
export function rollGear({ level, boss = false }, rng = Math.random) {
  if (rng() >= setting(boss ? "loot.gear_boss" : "loot.gear_normal")) return null;
  const slot = SLOTS[Math.floor(rng() * SLOTS.length)];
  const r = boss ? rng() : 0;
  const rarity = !boss ? "COMMON" : r < 0.6 ? "UNCOMMON" : r < 0.92 ? "RARE" : "EPIC";
  const pool = catalogue().filter((g) => g.slot === slot && g.tier === tierForLevel(level)); // built-in piece plus any admin-created one of that tier
  const piece = pool.length > 1 ? pool[Math.floor(rng() * pool.length)] : pool[0];
  return { gearId: piece?.id ?? `${slot}_${tierForLevel(level)}`, rarity };
}

// Shop pieces are common ones from the catalogue; the level requirement is checked when equipping.
export function shopPiece(gearId) {
  const def = getGear(gearId);
  if (!def) throw fail("INVALID_ITEM");
  return def;
}
export const allGear = () => catalogue();
