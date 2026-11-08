import test from "node:test";
import assert from "node:assert/strict";
import { strikeDamage, cooldownLeft, rewardFor, WORLD_COOLDOWN_MS, WORLD_HIT_MULT, PARTICIPATION_GOLD, SHARE_GOLD } from "../src/systems/world-event.js";

const stats = { power: 40, critChance: 0.05, passive: { dmgUp: 0 } };

test("a strike is always positive, scaled by the multiplier, and crits hit harder", () => {
  const normal = strikeDamage(stats, () => 0.5), crit = strikeDamage(stats, () => 0.01);
  assert.equal(normal.crit, false);
  assert.equal(normal.damage, Math.round(40 - 15) * WORLD_HIT_MULT);
  assert.ok(crit.crit && crit.damage > normal.damage);
  assert.ok(strikeDamage({ ...stats, power: 1 }, () => 0.5).damage >= WORLD_HIT_MULT, "weak players still deal damage");
});

test("the cooldown counts down from the last strike", () => {
  const t = new Date("2026-11-07T10:00:00Z");
  assert.equal(cooldownLeft(t, t), WORLD_COOLDOWN_MS);
  assert.equal(cooldownLeft(t, new Date(t.getTime() + WORLD_COOLDOWN_MS)), 0);
  assert.equal(cooldownLeft(t, new Date(t.getTime() + 10 * WORLD_COOLDOWN_MS)), 0);
});

test("rewards follow the damage share; an escaped boss pays half the gold and no crystal", () => {
  assert.deepEqual(rewardFor(500, 1000, true), { gold: PARTICIPATION_GOLD + SHARE_GOLD / 2, items: [{ id: "CRYSTAL_UP", qty: 1 }] });
  assert.deepEqual(rewardFor(50, 1000, true), { gold: Math.floor(PARTICIPATION_GOLD + SHARE_GOLD * 0.05), items: [] });
  assert.deepEqual(rewardFor(500, 1000, false), { gold: Math.floor((PARTICIPATION_GOLD + SHARE_GOLD / 2) / 2), items: [] });
  assert.equal(rewardFor(0, 0, true).gold, PARTICIPATION_GOLD, "no division by zero");
});
