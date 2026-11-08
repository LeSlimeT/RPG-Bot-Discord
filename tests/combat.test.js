import test from "node:test";
import assert from "node:assert/strict";
import { CLASS_DEFS, getSkillTree } from "../src/data/classes.js";
import { MONSTERS, EXAMS, RANK_ORDER } from "../src/data/monsters.js";
import { derivePlayer, newCombatState, resolveTurn } from "../src/systems/combat.js";

const player = { level: 1, strength: 5, agility: 5, intelligence: 5, vitality: 5, perception: 5, maxHp: 100, maxMp: 50 };
const monster = { id: "T", name: "Cible", hp: 100, attack: 20, defense: 0 };
const warrior = getSkillTree("WARRIOR");
const setup = (learnedSlots = [], p = player, m = monster) => {
  const learned = learnedSlots.map(([slot, level = 1]) => ({ skill: warrior[slot - 1], level }));
  const stats = derivePlayer(p, "WARRIOR", learned);
  return { ctx: { stats, monster: m, learned }, state: newCombatState(stats, m) };
};
// rng = 0.5 -> damage roll x1.0, no crit (crit chance 10%), no dodge (2.5%)
const mid = () => 0.5;

test("basic attack: deterministic damage, enemy retaliates, MP regenerates", () => {
  const { ctx, state } = setup();
  const r = resolveTurn(ctx, state, { type: "attack" }, mid);
  assert.equal(r.state.enemy.hp, 100 - 17);            // power 5*3+1*2 = 17, defense 0
  assert.equal(r.state.player.hp, 100 - 15);           // defense 5*2+1 = 11 -> 20 - 11*0.5 = 14.5 -> 15
  assert.equal(r.outcome, null);
  assert.equal(r.state.player.mp, 50);                 // capped at max
  assert.equal(state.enemy.hp, 100);                   // input state is never mutated
});
test("defend halves incoming damage; dodge can avoid the hit entirely", () => {
  const { ctx, state } = setup();
  assert.equal(resolveTurn(ctx, state, { type: "defend" }, mid).state.player.hp, 100 - 7); // round(14.5*0.5)=7
  assert.equal(resolveTurn(ctx, state, { type: "dodge" }, () => 0.5).state.player.hp, 100);  // 0.5 < 0.7
  assert.equal(resolveTurn(ctx, state, { type: "dodge" }, () => 0.9).state.player.hp, 100 - 16); // 0.9 fails the dodge and rolls x1.08: 21.6 - 5.5 -> 16
});
test("skill spends MP, starts its cooldown and cannot be reused immediately", () => {
  const { ctx, state } = setup([[1]]);
  const r = resolveTurn(ctx, state, { type: "skill", slot: 1 }, mid);
  assert.equal(r.state.player.mp, 50 - 8 + 3);
  assert.equal(r.state.player.cd[warrior[0].id], 1);   // cooldown 1 -> blocked next turn
  assert.throws(() => resolveTurn(ctx, r.state, { type: "skill", slot: 1 }, mid), { code: "ON_COOLDOWN" });
  const next = resolveTurn(ctx, r.state, { type: "attack" }, mid);
  assert.doesNotThrow(() => resolveTurn(ctx, next.state, { type: "skill", slot: 1 }, mid));
});
test("skill errors: not learned, passive slot, not enough MP, invalid action", () => {
  const { ctx, state } = setup([[1], [2]]);
  assert.throws(() => resolveTurn(ctx, state, { type: "skill", slot: 3 }, mid), { code: "SKILL_NOT_LEARNED" });
  assert.throws(() => resolveTurn(ctx, state, { type: "skill", slot: 2 }, mid), { code: "SKILL_NOT_LEARNED" });
  const poor = structuredClone(state); poor.player.mp = 2;
  assert.throws(() => resolveTurn(ctx, poor, { type: "skill", slot: 1 }, mid), { code: "NOT_ENOUGH_MP" });
  assert.throws(() => resolveTurn(ctx, state, { type: "cheat" }, mid), { code: "INVALID_ACTION" });
});
test("victory ends the turn without enemy retaliation; defeat is reported", () => {
  const weak = { ...monster, hp: 5 };
  const a = setup([], player, weak);
  const won = resolveTurn(a.ctx, a.state, { type: "attack" }, mid);
  assert.equal(won.outcome, "WON");
  assert.equal(won.state.player.hp, 100);
  const strong = { ...monster, attack: 500 };
  const b = setup([], player, strong);
  assert.equal(resolveTurn(b.ctx, b.state, { type: "defend" }, mid).outcome, "LOST");
});
test("bleed ticks every turn then expires; stun makes the enemy lose its turn", () => {
  const a = setup([[1], [2], [3], [4], [5]]);
  a.state.player.mp = 50;
  const bleed = resolveTurn(a.ctx, a.state, { type: "skill", slot: 5 }, mid);
  assert.deepEqual(bleed.state.enemy.bleed, { turns: 2, dmg: Math.round(a.ctx.stats.power * 0.35) });
  const t2 = resolveTurn(a.ctx, bleed.state, { type: "defend" }, mid);
  const t3 = resolveTurn(a.ctx, t2.state, { type: "defend" }, mid);
  assert.equal(t3.state.enemy.bleed, null);
  const mage = getSkillTree("MAGE");
  const learned = [{ skill: mage[4], level: 1 }];
  const stats = derivePlayer(player, "MAGE", learned);
  const stunned = resolveTurn({ stats, monster, learned }, newCombatState(stats, monster), { type: "skill", slot: 5 }, mid);
  assert.equal(stunned.state.player.hp, 100);
  assert.match(stunned.log.join(" "), /étourdi/);
});
test("Pas Voilé (evade) cancels this turn's enemy attack even with a bad dodge roll", () => {
  const assassin = getSkillTree("ASSASSIN");
  const learned = [{ skill: assassin[2], level: 1 }];
  const stats = derivePlayer(player, "ASSASSIN", learned);
  const r = resolveTurn({ stats, monster, learned }, newCombatState(stats, monster), { type: "skill", slot: 3 }, () => 0.99);
  assert.equal(r.state.player.hp, 100);
});
test("every skill has a valid effect and every monster and exam is consistent", () => {
  const passives = new Set(["defUp", "critUp", "dmgUp", "enemyWeak"]);
  for (const id of Object.keys(CLASS_DEFS)) {
    for (const s of getSkillTree(id)) {
      if (s.type === "passive") assert.ok(passives.has(s.effect.passive), s.id);
      else {
        const e = s.effect;
        assert.ok(e.m > 0 || e.guard, s.id);
        if (e.st) { assert.ok(["bleed", "weaken", "stun"].includes(e.st), s.id); assert.ok(e.t > 0, s.id); }
      }
    }
  }
  for (const m of Object.values(MONSTERS)) assert.ok(m.hp > 0 && m.attack > 0 && m.xp > 0, m.id);
  for (const [rank, e] of Object.entries(EXAMS)) {
    assert.ok(RANK_ORDER.includes(rank) && RANK_ORDER.indexOf(rank) > 0);
    assert.ok(e.requiredLevel > 0 && e.monster.hp > 0);
  }
});

import { combatId, parseCombatId } from "../src/systems/combat.js";
test("button ids round-trip and tampered ids are rejected", () => {
  assert.deepEqual(parseCombatId(combatId("abc123", 4, "attack")), { sessionId: "abc123", turn: 4, action: { type: "attack" } });
  assert.deepEqual(parseCombatId(combatId("abc123", 12, "s3")), { sessionId: "abc123", turn: 12, action: { type: "skill", slot: 3 } });
  assert.deepEqual(parseCombatId(combatId("abc", 2, "s6")), { sessionId: "abc", turn: 2, action: { type: "skill", slot: 6 } });
  for (const bad of ["combat:abc:1:s7", "combat:abc:1:s9", "combat:abc:1:s0", "combat:abc:x:attack", "combat:abc:1:heal", "combat:abc:1:attack:extra",
    "combat::1:attack", "other:abc:1:attack", "combat:abc:-1:attack", "combat:abc:0:attack", "", undefined]) {
    assert.equal(parseCombatId(bad), null, String(bad));
  }
});
