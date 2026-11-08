// One HP pool for every mode (hunt, exam, dungeon, tower): nothing heals on a win or a defeat; HP only comes back
// slowly with time (so a defeat never locks a character forever), with potions, or in a dungeon's rest room.
import { setting } from "../data/settings.js";
export const HP_REGEN_PER_MIN = 0.02; // share of max HP per minute

export function recoveredHp({ hp, maxHp, since }, now = Date.now()) {
  const minutes = Math.max(0, (now - since) / 60000);
  return Math.min(maxHp, Math.max(0, hp) + Math.floor(maxHp * setting("hp.regen_pct") * minutes));
}

// MP work like HP: what a fight leaves is saved, and it comes back slowly with time (rest rooms refill it).
export const currentMpOf = (p, now = Date.now()) =>
  Math.min(p.maxMp, Math.max(0, p.currentMp) + Math.floor(p.maxMp * setting("mp.regen_pct") * Math.max(0, (now - p.mpAt.getTime()) / 60000)));

// HP after drinking a potion that heals `amount` HP.
export const healed = (hp, maxHp, amount) => Math.min(maxHp, hp + amount);

// The HP a player really has now: the stored value plus the time-based regeneration since it was last saved.
export const currentHpOf = (p, now = Date.now()) => recoveredHp({ hp: p.currentHp, maxHp: p.maxHp, since: p.hpAt.getTime() }, now);
