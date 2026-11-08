import test from "node:test";
import assert from "node:assert/strict";
import { createLimiter } from "../src/systems/rate-limit.js";
import { withRetry } from "../src/services/retry.js";
import { MONSTERS } from "../src/data/monsters.js";
import { DUNGEON_MONSTERS } from "../src/data/dungeons.js";
import { derivePlayer, newCombatState, resolveTurn } from "../src/systems/combat.js";
import { CLASS_DEFS, getSkillTree } from "../src/data/classes.js";

test("the limiter allows a burst, blocks the excess, and frees up as the window slides", () => {
  const hit = createLimiter({ max: 3, windowMs: 1000 });
  assert.ok([0, 100, 200].every((t) => hit("a", t).ok));
  const blocked = hit("a", 300);
  assert.deepEqual([blocked.ok, blocked.retryAfterMs], [false, 700]);
  assert.ok(hit("b", 300).ok, "another user is unaffected");
  assert.ok(hit("a", 1000).ok, "the oldest hit left the window");
  const many = createLimiter({ max: 1, windowMs: 10 });
  for (let i = 0; i < 6000; i++) many(`u${i}`, i * 20); // exercises the memory cleanup
  assert.ok(many("late", 999999).ok);
});

test("withRetry retries only serialization conflicts, a limited number of times", async () => {
  let calls = 0;
  assert.equal(await withRetry(async () => { if (++calls < 3) throw Object.assign(new Error("x"), { code: "P2034" }); return "ok"; }), "ok");
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(withRetry(async () => { calls++; throw Object.assign(new Error("x"), { code: "P2034" }); }), { code: "P2034" });
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(withRetry(async () => { calls++; throw Object.assign(new Error("x"), { code: "OTHER" }); }), { code: "OTHER" });
  assert.equal(calls, 1, "other errors are not retried");
});

// Stress: thousands of random fights across every class and monster must end, with finite numbers and HP never above max.
test("combat engine stress: random fights always terminate with sane state", () => {
  let seed = 12345;
  const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const monsters = [...Object.values(MONSTERS), ...Object.values(DUNGEON_MONSTERS)];
  for (let n = 0; n < 3000; n++) {
    const baseId = Object.keys(CLASS_DEFS)[n % 6], level = 1 + (n % 90);
    const player = { level, strength: 5 + level, agility: 5 + level, intelligence: 5 + level, vitality: 5 + level, perception: 5 + level, maxHp: 100 + level * 20, maxMp: 50 + level * 5, className: baseId };
    const tree = getSkillTree(baseId);
    const learned = tree.filter((s) => level >= s.minLevel && !s.monarchOnly && !s.evolvedOnly).map((skill) => ({ skill, level: 1 }));
    const stats = derivePlayer(player, baseId, learned, {});
    const monster = monsters[n % monsters.length];
    let state = newCombatState(stats, monster), outcome = null, turns = 0;
    while (!outcome && turns++ < 2000) {
      const actives = learned.filter((l) => !l.skill.effect.passive);
      const pick = rng();
      const action = pick < 0.4 && actives.length ? { type: "skill", slot: actives[Math.floor(rng() * actives.length)].skill.slot } : { type: ["attack", "defend", "dodge"][Math.floor(rng() * 3)] };
      try { ({ state, outcome } = resolveTurn({ stats, monster, learned }, state, action, rng)); } catch (e) { if (e.code) continue; throw e; } // refused actions (cooldown, mana) are fine
      assert.ok(Number.isFinite(state.player.hp) && Number.isFinite(state.enemy.hp) && state.player.hp <= stats.maxHp);
    }
    assert.ok(outcome, `fight ${n} never ended`);
  }
});
