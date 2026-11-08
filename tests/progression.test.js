import test from "node:test";
import assert from "node:assert/strict";
import { applyXp, xpToNextLevel, MAX_LEVEL, POINTS_PER_LEVEL } from "../src/systems/progression.js";

test("xp below the threshold keeps the level and grants no points", () => {
  assert.deepEqual(applyXp({ level: 1, experience: 0 }, 99), { level: 1, experience: 99, levelsGained: 0, pointsGained: 0 });
});
test("xp at the threshold levels up and carries the remainder", () => {
  const r = applyXp({ level: 1, experience: 50 }, 60);
  assert.deepEqual(r, { level: 2, experience: 10, levelsGained: 1, pointsGained: POINTS_PER_LEVEL });
});
test("a large grant chains several level-ups", () => {
  const r = applyXp({ level: 1, experience: 0 }, xpToNextLevel(1) + xpToNextLevel(2) + 5);
  assert.equal(r.level, 3);
  assert.equal(r.experience, 5);
  assert.equal(r.pointsGained, 2 * POINTS_PER_LEVEL);
});
test("level is capped and no xp is stored at the cap", () => {
  const r = applyXp({ level: MAX_LEVEL - 1, experience: 0 }, 10 ** 9);
  assert.equal(r.level, MAX_LEVEL);
  assert.equal(r.experience, 0);
  assert.deepEqual(applyXp({ level: MAX_LEVEL, experience: 0 }, 50), { level: MAX_LEVEL, experience: 0, levelsGained: 0, pointsGained: 0 });
});
test("invalid xp amounts are rejected", () => {
  for (const bad of [0, -5, 1.5, NaN, "10"]) assert.throws(() => applyXp({ level: 1, experience: 0 }, bad), RangeError);
});
