// Validation of administrator-created content: pure, so every bound is testable. Nothing here touches Discord or the database.
import { randomBytes } from "node:crypto";
import { SLOTS } from "../data/gear.js";

const fail = (code) => Object.assign(new Error(code), { code });
const int = (v, min, max, code) => { if (!Number.isInteger(v) || v < min || v > max) throw fail(code); return v; };
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} '_.-]{0,28}[\p{L}\p{N}]$/u;
const name = (v) => { const n = typeof v === "string" ? v.trim() : ""; if (!NAME_RE.test(n)) throw fail("INVALID_NAME"); return n; };

export const newContentId = () => `c_${randomBytes(4).toString("hex")}`;

export function cleanMonster(i) {
  return { name: name(i.name), level: int(i.level, 1, 200, "INVALID_LEVEL"), hp: int(i.hp, 1, 10_000_000, "INVALID_HP"),
    attack: int(i.attack, 0, 100_000, "INVALID_ATTACK"), defense: int(i.defense, 0, 100_000, "INVALID_DEFENSE"), xp: int(i.xp, 0, 1_000_000, "INVALID_XP") };
}

export const BONUS_KEYS = ["attack", "vitality", "perception", "agility"];
export function cleanGear(i) {
  if (!SLOTS.includes(i.slot)) throw fail("INVALID_SLOT");
  const bonus = Object.fromEntries(BONUS_KEYS.filter((k) => (i.bonus?.[k] ?? 0) !== 0).map((k) => [k, int(i.bonus[k], 1, 500, "INVALID_BONUS")]));
  if (!Object.keys(bonus).length) throw fail("INVALID_BONUS");
  const description = typeof i.description === "string" ? i.description.trim().slice(0, 100) : "";
  return { name: name(i.name), description, slot: i.slot, tier: int(i.tier, 1, 5, "INVALID_TIER"), requiredLevel: int(i.requiredLevel, 1, 100, "INVALID_LEVEL"),
    price: int(i.price, 1, 10_000_000, "INVALID_PRICE"), bonus };
}

export const DUNGEON_RANKS = ["E", "D", "C", "B", "A", "S"];
// knows(id): does this monster id exist? Injected so the rule stays pure.
export function cleanDungeon(i, knows) {
  const pool = [...new Set((i.pool ?? []).filter(Boolean))];
  if (pool.length < 1 || pool.length > 3 || !pool.every(knows)) throw fail("INVALID_POOL");
  if (!i.boss || !knows(i.boss)) throw fail("INVALID_BOSS");
  if (!DUNGEON_RANKS.includes(i.rank)) throw fail("INVALID_RANK");
  return { name: name(i.name), rank: i.rank, requiredLevel: int(i.requiredLevel, 1, 100, "INVALID_LEVEL"), rooms: int(i.rooms, 1, 8, "INVALID_ROOMS"), pool, boss: i.boss, clearXp: int(i.clearXp, 0, 1_000_000, "INVALID_XP") };
}
