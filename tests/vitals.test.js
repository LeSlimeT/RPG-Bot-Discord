import test from "node:test";
import assert from "node:assert/strict";
import { currentMpOf } from "../src/systems/health.js";
import { derivePlayer, newCombatState, MONARCH_OPENING } from "../src/systems/combat.js";
import { newPartyState } from "../src/systems/party.js";

test("MP come back slowly with time and never exceed the maximum", () => {
  const t = new Date("2026-01-01T00:00:00Z");
  const p = { maxMp: 100, currentMp: 10, mpAt: t };
  assert.equal(currentMpOf(p, t.getTime()), 10);
  assert.equal(currentMpOf(p, t.getTime() + 5 * 60000), 20); // 2 % per minute
  assert.equal(currentMpOf(p, t.getTime() + 999 * 60000), 100);
  assert.equal(currentMpOf(p, t.getTime() - 60000), 10); // a clock skew never subtracts
});

const player = { strength: 5, agility: 5, intelligence: 5, vitality: 5, perception: 5, level: 60, maxHp: 100, maxMp: 100 };
const learned = [{ skill: { id: "m", monarchOnly: true, effect: {} }, level: 1 }, { skill: { id: "n", effect: {} }, level: 1 }];

test("a monarch skill starts on cooldown in every fight, other skills do not", () => {
  const stats = derivePlayer(player, "WARRIOR", learned);
  assert.deepEqual(newCombatState(stats, { hp: 10 }).player.cd, { m: MONARCH_OPENING });
  assert.equal(MONARCH_OPENING, 8);
  assert.deepEqual(newPartyState([{ id: "a", stats }], { hp: 10 }).members.a.cd, { m: 8 });
  assert.deepEqual(newCombatState(derivePlayer(player, "WARRIOR", []), { hp: 10 }).player.cd, {});
});

test("the opening cooldown is a copy, so one fight cannot change another", () => {
  const stats = derivePlayer(player, "WARRIOR", learned);
  newCombatState(stats, { hp: 10 }).player.cd.m = 0;
  assert.equal(stats.opening.m, 8);
});
