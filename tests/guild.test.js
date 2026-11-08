import test from "node:test";
import assert from "node:assert/strict";
import { validName, weekKey, missionTarget, missionStatus, MISSION_KILLS_PER_MEMBER } from "../src/systems/guild.js";
import { simulateDuel, openChallenge, getChallenge, takeChallenge, parseDuelId, duelId, DUEL_TTL_MS, DUEL_MAX_ROUNDS } from "../src/systems/duel.js";

test("guild names: 3-20 characters, letters, digits, spaces and ' _ - only", () => {
  for (const ok of ["Ombre", "Les Élus", "A-1", "x".repeat(20)]) assert.ok(validName(ok), ok);
  for (const bad of ["ab", "x".repeat(21), "@everyone", "-Ombre", "a<b>c", "", null, 5]) assert.ok(!validName(bad), String(bad));
});

test("the weekly mission resets on Monday 00:00 UTC and scales with the guild size", () => {
  assert.equal(weekKey(new Date("2026-11-09T00:00:00Z")), "2026-11-09"); // Monday
  assert.equal(weekKey(new Date("2026-11-08T23:59:59Z")), "2026-11-02"); // Sunday
  assert.equal(weekKey(new Date("2026-11-04T12:00:00Z")), "2026-11-02");
  assert.equal(missionTarget(0), MISSION_KILLS_PER_MEMBER);
  assert.equal(missionTarget(4), 4 * MISSION_KILLS_PER_MEMBER);
  const now = new Date("2026-11-04T12:00:00Z");
  assert.deepEqual(missionStatus({ missionKey: "2026-10-26", missionProgress: 99, missionPaidKey: null }, 2, now), { progress: 0, target: 50, done: false }, "stale week counts for nothing");
  assert.deepEqual(missionStatus({ missionKey: "2026-11-02", missionProgress: 70, missionPaidKey: "2026-11-02" }, 2, now), { progress: 50, target: 50, done: true });
});

const stats = (over = {}) => ({ power: 20, defense: 10, critChance: 0.05, dodgeChance: 0, maxHp: 100, passive: { dmgUp: 0 }, ...over });

test("a duel always ends with a winner; the stronger fighter wins; a coin decides a stalemate", () => {
  const strong = { name: "A", stats: stats({ power: 60 }) }, weak = { name: "B", stats: stats({ power: 12 }) };
  for (let i = 0; i < 50; i++) assert.equal(simulateDuel([strong, weak]).winner, 0);
  const wall = stats({ power: 1, defense: 1000, maxHp: 100 }); // nobody can hurt anybody beyond 1 per hit, so it times out
  const r = simulateDuel([{ name: "A", stats: wall }, { name: "B", stats: wall }], () => 0.5);
  assert.ok([0, 1].includes(r.winner) && r.rounds <= DUEL_MAX_ROUNDS);
  const dodger = { name: "D", stats: stats({ dodgeChance: 1 }) };
  assert.equal(simulateDuel([{ name: "A", stats: stats() }, dodger], () => 0).winner, 1, "all attacks dodged: the untouched fighter wins on health");
});

test("duel challenges validate, expire and are taken once; ids are strictly parsed", () => {
  assert.throws(() => openChallenge({ guildId: "g", challengerId: "a", targetId: "a" }), { code: "SELF_DUEL" });
  const c = openChallenge({ guildId: "g", challengerId: "a", targetId: "b" }, 0);
  assert.equal(getChallenge(c.id, DUEL_TTL_MS), null);
  const d = openChallenge({ guildId: "g", challengerId: "a", targetId: "b" });
  assert.ok(takeChallenge(d.id)); assert.equal(takeChallenge(d.id), null);
  assert.deepEqual(parseDuelId(duelId("0123abcd", "accept")), { id: "0123abcd", action: "accept" });
  for (const bad of ["duel:zz:accept", "duel:0123abcd:win", "trade:0123abcd:accept"]) assert.equal(parseDuelId(bad), null);
});
