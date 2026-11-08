// Pure party combat rules. A party fights one shared enemy; members act one at a time in a fixed
// order and the enemy acts once per round (the solo engine does the actual turn).
// No Discord, no database: state in, state out.
import { resolveTurn, enemyPhase } from "./combat.js";

export const PARTY_MAX = 4;
export const PARTY_MIN = 2;

// Shared enemy HP grows 80% per extra member: a full party finishes a fight slightly faster than a solo player.
export const partyHp = (hp, size) => Math.round(hp * (1 + 0.8 * (size - 1)));
export const scaleMonster = (monster, size) => ({ ...monster, hp: partyHp(monster.hp, size) });

const fail = (code) => Object.assign(new Error(code), { code });
const alive = (state, id) => state.members[id].hp > 0;

// members: [{ id, stats }] in rotation order. carry: { [id]: { hp, mp } } brought over from a previous room.
// A round = every standing member acts once (state.done), then the enemy acts once against a random standing member.
export function newPartyState(members, monster, carry = {}) {
  return {
    enemy: { hp: monster.hp, bleed: null, weaken: 0, stun: 0 },
    members: Object.fromEntries(members.map(({ id, stats }) => [id, {
      hp: Math.min(stats.maxHp, carry[id]?.hp ?? stats.maxHp), mp: Math.min(stats.maxMp, carry[id]?.mp ?? stats.maxMp), cd: { ...stats.opening }
    }])),
    order: members.map((m) => m.id),
    done: []
  };
}

export const actorOf = (state) => state.order.find((id) => alive(state, id) && !state.done.includes(id));

// ctxs/names: { [memberId]: combat context } / { [memberId]: display name }.
// Returns { state, log, events, outcome } with outcome WON (enemy dead), LOST (everyone down) or null.
export function resolvePartyTurn({ ctxs, names }, previous, actorId, action, rng = Math.random) {
  if (actorOf(previous) !== actorId) throw fail("NOT_YOUR_TURN");
  const sub = resolveTurn(ctxs[actorId], { player: previous.members[actorId], enemy: previous.enemy }, action, rng, { enemy: false });
  const state = structuredClone(previous);
  state.members[actorId] = { ...sub.state.player, stance: sub.stance };
  state.enemy = sub.state.enemy;
  state.done.push(actorId);
  const log = [`**${names[actorId]}** agit :`, ...sub.log];
  const events = [...sub.events];

  let outcome = state.enemy.hp <= 0 ? "WON" : null;
  const roundOver = state.order.every((id) => !alive(state, id) || state.done.includes(id));
  if (!outcome && roundOver) {
    const standing = state.order.filter((id) => alive(state, id));
    const target = standing[Math.floor(rng() * standing.length)];
    log.push("**Tour de l'ennemi :**");
    const hp = state.members[target];
    const sub2 = { player: hp, enemy: state.enemy };
    outcome = enemyPhase(ctxs[target], sub2, hp.stance ?? {}, rng, log, events, names[target]);
    if (hp.hp <= 0) { hp.hp = 0; log.push(`💀 **${names[target]}** est à terre.`); }
    if (!outcome && !state.order.some((id) => alive(state, id))) outcome = "LOST";
    for (const id of state.order) delete state.members[id].stance;
    state.done = [];
  }
  return { state, log, events, outcome };
}
