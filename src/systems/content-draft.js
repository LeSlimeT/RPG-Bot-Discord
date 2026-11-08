// Pure logic of the "create / edit content" wizard (monsters, gear, dungeons) shared by /panel and the web dashboard:
// the choices offered in drop-down menus, the values they compute (a monster's stats from its level), and the in-memory drafts.
// Nothing here touches Discord or the database; the content services still validate the final result.
import { SLOTS, tierDefaults, TIER_COUNT } from "../data/gear.js";
import { huntMonsters } from "../data/monsters.js";
import { DUNGEON_MONSTERS } from "../data/dungeons.js";
import { DUNGEON_RANKS, BONUS_KEYS } from "./admin-content.js";

const fail = (code) => Object.assign(new Error(code), { code });

// Drop-down values (a Discord menu holds 25 options at most).
export const MONSTER_LEVELS = [1, 3, 5, 8, 10, 13, 15, 18, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200];
export const REQUIRED_LEVELS = [1, 2, 5, 7, 10, 13, 15, 20, 23, 25, 30, 34, 40, 45, 50, 60, 70, 80, 90, 100];
export const CLEAR_XP = [0, 100, 150, 250, 400, 500, 1000, 1500, 2500, 3000, 5000, 7000, 10000, 15000, 25000, 50000, 100000];
export const ROOMS = [1, 2, 3, 4, 5, 6, 7, 8];
export const TIERS = Array.from({ length: TIER_COUNT }, (_, i) => i + 1);
export const STAT_LABEL = { attack: "Attaque", vitality: "Vitalité", perception: "Perception", agility: "Agilité" };
export { DUNGEON_RANKS, SLOTS, BONUS_KEYS };

// Anchors taken from the built-in monsters and rank exams: [level, hp, attack, defense, xp]. In between: straight line; above 50: the last slope.
const ANCHORS = [[1, 80, 8, 2, 40], [3, 200, 14, 4, 90], [6, 420, 24, 7, 200], [10, 800, 38, 12, 480], [20, 1350, 75, 25, 1500], [30, 2400, 115, 40, 3000], [40, 3750, 160, 58, 5500], [50, 5700, 215, 80, 9000]];
const at = (level, col) => {
  const i = ANCHORS.findIndex((a) => a[0] >= level);
  if (i === 0) return ANCHORS[0][col];
  const [lo, hi] = i === -1 ? ANCHORS.slice(-2) : [ANCHORS[i - 1], ANCHORS[i]];
  return Math.max(col === 3 ? 0 : 1, Math.round(lo[col] + (hi[col] - lo[col]) * (level - lo[0]) / (hi[0] - lo[0])));
};
export const monsterDefaults = (level) => ({ hp: at(level, 1), attack: at(level, 2), defense: at(level, 3), xp: at(level, 4) });

// Every monster an admin can put in a dungeon (hunt monsters, dungeon bosses, created ones), weakest first.
export const allMonsters = () => [...huntMonsters(), ...Object.values(DUNGEON_MONSTERS)].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
export const MONSTER_PAGE = 25;

export function newDraft(kind, row = null) {
  if (kind === "monster") return row ? { name: row.name, level: row.level, hp: row.hp, attack: row.attack, defense: row.defense, xp: row.xp } : { name: "", level: 10, ...monsterDefaults(10) };
  if (kind === "gear") return row ? { name: row.name, description: row.description ?? "", slot: row.slot, tier: row.tier, requiredLevel: row.requiredLevel, price: row.price, bonus: { ...row.bonus } }
    : { name: "", description: "", slot: "WEAPON", tier: 1, ...tierDefaults("WEAPON", 1), bonus: {} };
  if (kind === "dungeon") return row ? { name: row.name, rank: row.rank, requiredLevel: row.requiredLevel, rooms: row.rooms, clearXp: row.clearXp, pool: [...row.pool], boss: row.boss }
    : { name: "", rank: "E", requiredLevel: 1, rooms: 3, clearXp: 150, pool: [], boss: null };
  throw fail("INVALID_FORMAT");
}

const oneOf = (list, v) => { const x = typeof list[0] === "number" ? Number(v) : String(v); if (!list.includes(x)) throw fail("INVALID_FORMAT"); return x; };

// pick: one value from a drop-down. `pool` is the only field that takes an array (the ids chosen on the current page of monsters).
export function applyPick(kind, draft, field, value, { pageIds = [] } = {}) {
  const d = { ...draft };
  if (kind === "monster" && field === "level") Object.assign(d, { level: oneOf(MONSTER_LEVELS, value) }, monsterDefaults(Number(value)));
  else if (kind === "gear" && field === "slot") Object.assign(d, { slot: oneOf(SLOTS, value), price: tierDefaults(oneOf(SLOTS, value), d.tier).price });
  else if (kind === "gear" && field === "tier") Object.assign(d, { tier: oneOf(TIERS, value) }, tierDefaults(d.slot, Number(value)));
  else if (kind === "gear" && field === "rlevel") d.requiredLevel = oneOf(REQUIRED_LEVELS, value);
  else if (kind === "dungeon" && field === "rank") d.rank = oneOf(DUNGEON_RANKS, value);
  else if (kind === "dungeon" && field === "rlevel") d.requiredLevel = oneOf(REQUIRED_LEVELS, value);
  else if (kind === "dungeon" && field === "rooms") d.rooms = oneOf(ROOMS, value);
  else if (kind === "dungeon" && field === "xp") d.clearXp = oneOf(CLEAR_XP, value);
  else if (kind === "dungeon" && field === "boss") d.boss = String(value);
  else if (kind === "dungeon" && field === "pool") {
    d.pool = [...new Set([...d.pool.filter((id) => !pageIds.includes(id)), ...value])];
    if (d.pool.length > 3) throw fail("INVALID_POOL");
  } else throw fail("INVALID_FORMAT");
  return d;
}

// Points of one stat on a piece (0 removes the bonus).
export function setBonus(draft, stat, points) {
  if (!BONUS_KEYS.includes(stat) || !Number.isInteger(points) || points < 0 || points > 500) throw fail("INVALID_BONUS");
  const bonus = { ...draft.bonus };
  if (points === 0) delete bonus[stat]; else bonus[stat] = points;
  return { ...draft, bonus };
}

// The text modal: name (and, for monsters, each number in its own field; for gear, price and description).
const whole = (text) => { if (!/^\d+$/.test(String(text ?? "").trim())) throw fail("INVALID_FORMAT"); return Number(String(text).trim()); };
export function applyText(kind, draft, v) {
  if (kind === "monster") return { ...draft, name: v.name, attack: whole(v.attack), defense: whole(v.defense), hp: whole(v.hp), xp: whole(v.xp) };
  if (kind === "gear") return { ...draft, name: v.name, price: whole(v.price), description: String(v.description ?? "") };
  return { ...draft, name: v.name };
}

// ---- drafts in memory (a bot restart drops them: nothing is lost, the admin starts the form again) ----
const TTL_MS = 30 * 60_000;
const store = new Map();
const k = (userId, kind) => `${userId}:${kind}`;
export function saveDraft(userId, kind, state, now = Date.now()) {
  for (const [key, v] of store) if (v.expires <= now) store.delete(key);
  store.set(k(userId, kind), { ...state, expires: now + TTL_MS });
}
export const loadDraft = (userId, kind, now = Date.now()) => { const v = store.get(k(userId, kind)); return v && v.expires > now ? v : null; };
export const dropDraft = (userId, kind) => store.delete(k(userId, kind));
