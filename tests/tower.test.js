import test from "node:test";
import assert from "node:assert/strict";
import { towerMonster, floorKind, floorLevel, parseTowerId, TRIAL_TURN_LIMIT, MAX_FLOOR } from "../src/systems/tower.js";

test("floor kinds: trial every 5th floor, guardian every 10th", () => {
  assert.deepEqual([1, 4, 5, 9, 10, 15, 20].map(floorKind), ["NORMAL", "NORMAL", "TRIAL", "NORMAL", "GUARDIAN", "TRIAL", "GUARDIAN"]);
});

test("trials carry a turn limit; other floors do not", () => {
  assert.equal(towerMonster(5).turnLimit, TRIAL_TURN_LIMIT);
  assert.equal(towerMonster(10).turnLimit, undefined);
  assert.equal(towerMonster(1).turnLimit, undefined);
});

test("monsters are deterministic, grow with the floor and stay valid", () => {
  assert.deepEqual(towerMonster(12), towerMonster(12));
  for (const n of [1, 2, 5, 10, 50, 100, MAX_FLOOR]) {
    const m = towerMonster(n);
    for (const k of ["hp", "attack", "defense", "xp"]) assert.ok(Number.isInteger(m[k]) && m[k] > 0, `${k} at floor ${n}`);
  }
  for (const [a, b] of [[1, 11], [11, 21], [21, 41]]) assert.ok(towerMonster(b).hp > towerMonster(a).hp);
  assert.ok(towerMonster(10).xp > towerMonster(9).xp, "guardians pay more");
  assert.equal(floorLevel(1), 1);
  assert.equal(towerMonster(10).name, "Gardien de Pierre");
  assert.equal(towerMonster(110).name, "Gardien de Pierre", "guardian names cycle");
});

test("invalid floors and ids are rejected", () => {
  for (const n of [0, -1, 1.5, MAX_FLOOR + 1, "3"]) assert.throws(() => towerMonster(n), { code: "INVALID_FLOOR" });
  assert.equal(parseTowerId("T12"), 12);
  for (const bad of ["T0", "T01", "T", "12", "T12x", "T99999", "SLIME"]) assert.equal(parseTowerId(bad), null);
});

import { recoveredHp, HP_REGEN_PER_MIN } from "../src/systems/health.js";
import { TOWER_TAG } from "../src/systems/tower.js";

test("HP regenerates slowly with time, never above max, never from nothing but the stored value", () => {
  const t0 = 1_000_000;
  assert.equal(recoveredHp({ hp: 40, maxHp: 100, since: t0 }, t0), 40, "nothing heals instantly");
  assert.equal(recoveredHp({ hp: 40, maxHp: 100, since: t0 }, t0 + 60_000), 40 + Math.floor(100 * HP_REGEN_PER_MIN));
  assert.equal(recoveredHp({ hp: 40, maxHp: 100, since: t0 }, t0 + 24 * 3600_000), 100, "capped at max");
  assert.equal(recoveredHp({ hp: 0, maxHp: 100, since: t0 }, t0 + 5_000), 0);
  assert.equal(recoveredHp({ hp: 40, maxHp: 100, since: t0 }, t0 - 5_000), 40, "clock skew never removes HP");
});

test("trials are mini bosses and guardians are guardians; normal floors have no tag", () => {
  assert.equal(TOWER_TAG[towerMonster(5).kind], "MINI BOSS");
  assert.equal(TOWER_TAG[towerMonster(10).kind], "GARDIEN");
  assert.equal(TOWER_TAG[towerMonster(3).kind], undefined);
});
