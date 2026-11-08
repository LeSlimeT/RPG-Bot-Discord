// Pure world-boss rules: the damage of one strike, the cooldown and the end-of-event rewards. No Discord, no database.
import { setting } from "../data/settings.js";
export const WORLD_BOSS_DEFENSE = 30;
export const WORLD_HIT_MULT = 10; // a strike is a big, rare action: ten times a normal hit
export const WORLD_COOLDOWN_MS = 5 * 60 * 1000;
export const MIN_EVENT_HP = 1000;
export const MAX_EVENT_HP = 10_000_000;
export const MIN_EVENT_MINUTES = 1;
export const MAX_EVENT_MINUTES = 7 * 24 * 60;
export const PARTICIPATION_GOLD = 300;
export const SHARE_GOLD = 3000; // split by damage share
export const CRYSTAL_SHARE = 0.1; // at least 10 % of the damage earns a reinforcement crystal (boss defeated only)

// stats come from derivePlayer. Same formula as PvE with the world boss's defense.
export function strikeDamage(stats, rng = Math.random) {
  const crit = rng() < stats.critChance;
  const base = stats.power * (1 + stats.passive.dmgUp) * (0.9 + 0.2 * rng());
  return { crit, damage: Math.max(1, Math.round((base - WORLD_BOSS_DEFENSE * 0.5) * (crit ? 1.5 : 1))) * WORLD_HIT_MULT };
}

export const cooldownLeft = (lastHitAt, now = new Date()) => Math.max(0, new Date(lastHitAt).getTime() + setting("world.cooldown_min") * 60000 - now.getTime());

// Reward for one participant. A boss that survives until the deadline pays half the gold and no crystal.
export function rewardFor(damage, totalDamage, defeated) {
  const share = totalDamage > 0 ? damage / totalDamage : 0;
  const gold = Math.floor((PARTICIPATION_GOLD + SHARE_GOLD * share) * (defeated ? 1 : 0.5));
  return { gold, items: defeated && share >= CRYSTAL_SHARE ? [{ id: "CRYSTAL_UP", qty: 1 }] : [] };
}
