import { talentFactor } from "../data/talents.js";
import { healed } from "./health.js";
// Pure turn-based combat engine. No Discord, no database: state in, state out.
// `rng` is injectable (returns [0,1)) so every outcome can be tested deterministically.

export const ATTACK_STAT = Object.freeze({
  WARRIOR: "strength", ASSASSIN: "agility", MAGE: "intelligence",
  ARCHER: "agility", SUMMONER: "intelligence", NECROMANCER: "intelligence"
});
const PASSIVE_PER_LEVEL = Object.freeze({ defUp: 0.04, critUp: 0.03, dmgUp: 0.04, enemyWeak: 0.03, mpRegen: 2 });
export const BASE_MP_REGEN = 3;
export const combatId = (sessionId, turn, action) => `combat:${sessionId}:${turn}:${action}`;

// Button ids come from the client and are never trusted: anything malformed returns null.
// "attack" | "defend" | "dodge" | "leave" | "s<1-6>" | "p<1-3>" -> { sessionId, turn, action }
export function parseCombatId(customId) {
  const [prefix, sessionId, turn, token, extra] = String(customId).split(":");
  if (prefix !== "combat" || !sessionId || extra !== undefined || !/^[1-9]\d{0,5}$/.test(turn ?? "")) return null;
  if (["attack", "defend", "dodge", "leave"].includes(token)) return { sessionId, turn: Number(turn), action: { type: token } };
  const slot = /^s([1-6])$/.exec(token ?? "");
  if (slot) return { sessionId, turn: Number(turn), action: { type: "skill", slot: Number(slot[1]) } };
  const potion = /^p([1-3])$/.exec(token ?? "");
  return potion ? { sessionId, turn: Number(turn), action: { type: "potion", slot: Number(potion[1]) } } : null;
}

const fail = (code) => Object.assign(new Error(code), { code });

// learned: [{ skill, level }] where skill comes from getSkillTree().
// bonus: equipment totals in attribute points { attack, vitality, perception, agility } (see systems/gear.js).
// A monarch skill is not available at the start of a fight: it needs this many turns first.
export const MONARCH_OPENING = 8;
export function derivePlayer(player, baseClassId, learned, bonus = {}) {
  const passive = { defUp: 0, critUp: 0, dmgUp: 0, enemyWeak: 0, mpRegen: 0 };
  for (const { skill, level } of learned) {
    const kind = skill.effect.passive;
    if (kind) passive[kind] += PASSIVE_PER_LEVEL[kind] * level;
  }
  const attackKey = ATTACK_STAT[baseClassId] ?? "strength";
  // Equipment adds attribute points: `attack` goes to the class attack attribute, the others to their own.
  const attr = (k) => Math.max(1, Math.round((player[k] + (bonus[k] ?? 0) + (k === attackKey ? (bonus.attack ?? 0) : 0)) * talentFactor(player.talentId, k)));
  return {
    power: attr(attackKey) * 3 + player.level * 2,
    defense: attr("vitality") * 2 + player.level,
    critChance: Math.min(0.75, 0.05 + attr("perception") * 0.01 + passive.critUp),
    dodgeChance: Math.min(0.3, attr("agility") * 0.005),
    maxHp: player.maxHp,
    maxMp: player.maxMp,
    mpRegen: BASE_MP_REGEN + Math.floor(player.level / 10) + passive.mpRegen,
    passive,
    opening: Object.fromEntries(learned.filter(({ skill }) => skill.monarchOnly).map(({ skill }) => [skill.id, MONARCH_OPENING]))
  };
}

// carry: HP/MP brought over from a previous room (dungeons); capped to the maximums.
export const newCombatState = (stats, monster, carry = {}) => ({
  player: { hp: Math.min(stats.maxHp, carry.hp ?? stats.maxHp), mp: Math.min(stats.maxMp, carry.mp ?? stats.maxMp), cd: { ...stats.opening } },
  enemy: { hp: monster.hp, bleed: null, weaken: 0, stun: 0 }
});

// action: { type: "attack"|"defend"|"dodge" } or { type: "skill", slot }
// Enemy side of a round: bleed tick, then stun / dodge / attack on state.player. Mutates `state`, returns "WON" or null.
// `who` (party only) names the targeted member in the log.
export function enemyPhase({ stats, monster }, state, { guard, evade, dodgeBoost }, rng, log, events, who = null) {
  const { player: pl, enemy: en } = state;
  const roll = () => 0.9 + 0.2 * rng();
  const you = who ? `**${who}**` : "Tu";
  if (en.bleed) {
    en.hp -= en.bleed.dmg;
    log.push(`Saignement : **${en.bleed.dmg}** dégâts.`);
    events.push({ t: "dot", dmg: en.bleed.dmg });
    if (--en.bleed.turns <= 0) en.bleed = null;
    if (en.hp <= 0) return "WON";
  }
  if (en.stun > 0) { en.stun--; log.push(`${monster.name} est étourdi et perd son tour.`); events.push({ t: "stun" }); }
  else if (evade || rng() < (dodgeBoost ? 0.7 : stats.dodgeChance)) { log.push(`${you} esquive${who ? "" : "s"} l'attaque de ${monster.name}.`); events.push({ t: "dodge" }); }
  else {
    const raw = monster.attack * roll() * (en.weaken > 0 ? 0.75 : 1) * (1 - stats.passive.enemyWeak);
    const reduction = (guard ? 0.5 : 1) * (1 - Math.min(0.6, stats.passive.defUp));
    const dmg = Math.max(1, Math.round((raw - stats.defense * 0.5) * reduction));
    pl.hp -= dmg;
    log.push(who ? `${monster.name} frappe ${you} : **${dmg}** dégâts.` : `${monster.name} t'inflige **${dmg}** dégâts.`);
    events.push({ t: "enemy_hit", dmg });
  }
  if (en.weaken > 0) en.weaken--;
  return null;
}

// opts.enemy === false: only the player's action resolves (party rounds: the enemy acts once after every member).
export function resolveTurn({ stats, monster, learned }, previous, action, rng = Math.random, opts = {}) {
  const state = structuredClone(previous);
  const { player: pl, enemy: en } = state;
  const log = [];
  const events = []; // structured twin of the log, used to draw the scene
  const roll = () => 0.9 + 0.2 * rng();
  let guard = false, evade = false, dodgeBoost = false, mpBonus = 0;

  const hit = (mult, slot = 0) => {
    const crit = rng() < stats.critChance;
    const base = stats.power * mult * (1 + stats.passive.dmgUp) * roll();
    const dmg = Math.max(1, Math.round((base - monster.defense * 0.5) * (crit ? 1.5 : 1)));
    en.hp -= dmg;
    log.push(`Tu infliges **${dmg}** dégâts${crit ? " (**critique !**)" : ""}.`);
    events.push({ t: "hit", dmg, crit, slot });
    return dmg;
  };

  if (action.type === "attack") hit(1);
  else if (action.type === "defend") { guard = true; mpBonus = 5; log.push("Tu te mets en garde : dégâts divisés par 2."); events.push({ t: "guard" }); }
  else if (action.type === "dodge") { dodgeBoost = true; log.push("Tu te prépares à esquiver."); }
  else if (action.type === "potion") {
    // `amount` is filled in by the service from the item catalogue, never taken from the client.
    if (!(action.amount > 0)) throw fail("INVALID_ACTION");
    if (pl.hp >= stats.maxHp) throw fail("HP_FULL");
    const before = pl.hp;
    pl.hp = healed(pl.hp, stats.maxHp, action.amount);
    log.push(`Tu bois une potion : **+${pl.hp - before}** PV.`);
    events.push({ t: "heal", amount: pl.hp - before });
  } else if (action.type === "skill") {
    const entry = learned.find((l) => l.skill.slot === action.slot && !l.skill.effect.passive);
    if (!entry) throw fail("SKILL_NOT_LEARNED");
    const { skill, level } = entry;
    if (pl.mp < skill.manaCost) throw fail("NOT_ENOUGH_MP");
    if (pl.cd[skill.id] > 0) throw fail("ON_COOLDOWN");
    const e = skill.effect;
    pl.mp -= skill.manaCost;
    if (skill.cooldown > 0) pl.cd[skill.id] = skill.cooldown + 1; // decremented at end of this same turn
    log.push(`Tu utilises **${skill.name}** (−${skill.manaCost} MP).`);
    let dealt = 0;
    if (e.m) dealt = hit(e.m * (1 + 0.1 * (level - 1)), action.slot);
    if (e.st === "bleed") { en.bleed = { turns: e.t, dmg: Math.round(stats.power * 0.35) }; log.push("L'ennemi saigne."); events.push({ t: "status", name: "bleed" }); }
    if (e.st === "weaken") { en.weaken = Math.max(en.weaken, e.t); log.push("L'ennemi est affaibli."); events.push({ t: "status", name: "weaken" }); }
    if (e.st === "stun") { en.stun = Math.max(en.stun, e.t); log.push("L'ennemi est étourdi."); events.push({ t: "status", name: "stun" }); }
    if (e.guard) { guard = true; events.push({ t: "guard" }); }
    if (e.evade) evade = true;
    const hpBeforeHeal = pl.hp;
    if (e.heal) pl.hp = Math.min(stats.maxHp, pl.hp + Math.round(stats.maxHp * e.heal));
    if (e.drain) pl.hp = Math.min(stats.maxHp, pl.hp + Math.round(dealt * e.drain));
    if (pl.hp > hpBeforeHeal) events.push({ t: "heal", amount: pl.hp - hpBeforeHeal });
    if (e.self) pl.hp = Math.max(1, pl.hp - Math.round(stats.maxHp * e.self));
  } else throw fail("INVALID_ACTION");

  let outcome = en.hp <= 0 ? "WON" : null;
  const stance = { guard, evade, dodgeBoost };
  if (!outcome && opts.enemy !== false) {
    outcome = enemyPhase({ stats, monster }, state, stance, rng, log, events, opts.who);
    if (!outcome && pl.hp <= 0) outcome = "LOST";
  }

  const mpBefore = pl.mp;
  pl.mp = Math.min(stats.maxMp, pl.mp + stats.mpRegen + mpBonus);
  if (pl.mp > mpBefore) log.push(`Régénération : +${pl.mp - mpBefore} MP.`);
  for (const id of Object.keys(pl.cd)) if (--pl.cd[id] <= 0) delete pl.cd[id];
  return { state, log, events, outcome, stance };
}
