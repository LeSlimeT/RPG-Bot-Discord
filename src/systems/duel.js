// Pure PvP foundation: friendly duels resolved automatically from the combat stats (basic attacks only, no skills yet).
// Offers live in memory like lobbies. No Discord, no database.
import { randomBytes } from "node:crypto";

export const DUEL_TTL_MS = 5 * 60 * 1000;
export const DUEL_MAX_ROUNDS = 30;
const challenges = new Map();
const fail = (code) => Object.assign(new Error(code), { code });

export const duelId = (id, action) => `duel:${id}:${action}`;
export function parseDuelId(customId) {
  const m = /^duel:([0-9a-f]{8}):(accept|decline)$/.exec(String(customId));
  return m ? { id: m[1], action: m[2] } : null;
}

export function openChallenge({ guildId, challengerId, targetId }, now = Date.now()) {
  if (challengerId === targetId) throw fail("SELF_DUEL");
  const c = { id: randomBytes(4).toString("hex"), guildId, challengerId, targetId, expiresAt: now + DUEL_TTL_MS };
  challenges.set(c.id, c);
  return c;
}
export function getChallenge(id, now = Date.now()) {
  const c = challenges.get(id);
  if (c && c.expiresAt <= now) challenges.delete(id);
  return challenges.get(id) ?? null;
}
export const takeChallenge = (id, now = Date.now()) => { const c = getChallenge(id, now); if (c) challenges.delete(id); return c; };

// fighters: [{ name, stats }] with stats from derivePlayer. Both start at full HP and nothing is lost afterwards.
// Returns { winner: 0|1, hp: [a, b], rounds }. Same damage formula as PvE, with the defender's defense in place of a monster's.
export function simulateDuel(fighters, rng = Math.random) {
  const hp = fighters.map((f) => f.stats.maxHp);
  const first = rng() < 0.5 ? 0 : 1;
  for (let round = 1; round <= DUEL_MAX_ROUNDS; round++) {
    for (const att of [first, 1 - first]) {
      const a = fighters[att].stats, d = fighters[1 - att].stats, def = 1 - att;
      if (rng() < d.dodgeChance) continue;
      const crit = rng() < a.critChance;
      const base = a.power * (1 + a.passive.dmgUp) * (0.9 + 0.2 * rng());
      hp[def] -= Math.max(1, Math.round((base - d.defense * 0.5) * (crit ? 1.5 : 1)));
      if (hp[def] <= 0) return { winner: att, hp: hp.map((h) => Math.max(0, h)), rounds: round };
    }
  }
  const ratio = hp.map((h, i) => h / fighters[i].stats.maxHp); // no knockout: the healthiest fighter wins, a tie goes to a coin flip
  return { winner: ratio[0] === ratio[1] ? (rng() < 0.5 ? 0 : 1) : ratio[0] > ratio[1] ? 0 : 1, hp, rounds: DUEL_MAX_ROUNDS };
}
