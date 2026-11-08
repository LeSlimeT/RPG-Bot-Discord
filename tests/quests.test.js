import test from "node:test";
import assert from "node:assert/strict";
import { QUESTS } from "../src/data/quests.js";
import { MONSTERS, RANK_ORDER } from "../src/data/monsters.js";
import { utcDayKey, nextResetAt, periodKeyFor, matchesEvent, evaluateBoard, planClaims } from "../src/systems/quests.js";

const player = (o = {}) => ({ level: 1, rank: "E", className: null, ...o });
const NOW = new Date("2026-11-04T23:59:59Z");
const board = (p, rows = [], now = NOW) => evaluateBoard(QUESTS, { player: p, rows, now });
const entry = (b, id) => b.find((e) => e.quest.id === id);

test("daily period follows the UTC day and resets at 00:00 UTC", () => {
  assert.equal(utcDayKey(NOW), "2026-11-04");
  assert.equal(utcDayKey(new Date("2026-11-05T00:00:00Z")), "2026-11-05");
  assert.equal(nextResetAt(NOW).toISOString(), "2026-11-05T00:00:00.000Z");
  assert.equal(periodKeyFor(QUESTS.find((q) => q.type === "DAILY"), NOW), "2026-11-04");
  assert.equal(periodKeyFor(QUESTS.find((q) => q.type === "MAIN"), NOW), "once");
});

test("kill events match by monster id and minimum level", () => {
  const kill = (monster) => ({ kind: "KILL", monster });
  assert.equal(matchesEvent({ kind: "KILL", target: 1 }, kill(MONSTERS.SLIME)), true);
  assert.equal(matchesEvent({ kind: "KILL", monsterId: "GOBLIN" }, kill(MONSTERS.SLIME)), false);
  assert.equal(matchesEvent({ kind: "KILL", minMonsterLevel: 3 }, kill(MONSTERS.SLIME)), false);
  assert.equal(matchesEvent({ kind: "KILL", minMonsterLevel: 3 }, kill(MONSTERS.GOBLIN)), true);
  assert.equal(matchesEvent({ kind: "LEARN_SKILL" }, kill(MONSTERS.SLIME)), false);
});

test("a new player sees dailies, the first main quest and level-free secondaries, but no hidden or locked quests", () => {
  const visible = board(player()).filter((e) => e.visible).map((e) => e.quest.id);
  assert.deepEqual(visible, ["DAILY_HUNT_3", "DAILY_HUNT_6", "DAILY_PREY", "SEC_FIRST_BLOOD", "SEC_APPRENTICE", "MAIN_1"]);
});

test("a hidden quest appears only after progress, and a level-gated quest only at its level", () => {
  const row = (questId, progress, extra = {}) => ({ questId, periodKey: "once", progress, ...extra });
  assert.equal(entry(board(player(), [row("HID_SLIMES", 1)]), "HID_SLIMES").visible, true);
  assert.equal(entry(board(player()), "HID_SLIMES").visible, false);
  assert.equal(entry(board(player(), [row("SEC_GOBLINS", 3)]), "SEC_GOBLINS").visible, false); // level 1 < 3
  assert.equal(entry(board(player({ level: 3 }), [row("SEC_GOBLINS", 3)]), "SEC_GOBLINS").claimable, true);
});

test("progress is capped at the target and a claimed one-time quest disappears; a claimed daily stays listed", () => {
  const b = board(player(), [
    { questId: "SEC_FIRST_BLOOD", periodKey: "once", progress: 9, claimedAt: NOW },
    { questId: "DAILY_HUNT_3", periodKey: "2026-11-04", progress: 9, claimedAt: NOW }
  ]);
  assert.equal(entry(b, "SEC_FIRST_BLOOD").progress, 1);
  assert.equal(entry(b, "SEC_FIRST_BLOOD").visible, false);
  assert.equal(entry(b, "DAILY_HUNT_3").visible, true);
  assert.equal(entry(b, "DAILY_HUNT_3").claimable, false);
});

test("yesterday's daily progress does not count today", () => {
  const rows = [{ questId: "DAILY_HUNT_3", periodKey: "2026-11-03", progress: 3 }];
  assert.equal(entry(board(player(), rows), "DAILY_HUNT_3").progress, 0);
});

test("main quests form a strict chain and a single claim plan follows it", () => {
  const p = player({ level: 12, rank: "D", className: "ASSASSIN" });
  assert.deepEqual(planClaims(QUESTS, { player: p, rows: [], now: NOW }).map((q) => q.id), ["MAIN_1", "MAIN_2", "MAIN_3"]);
  // MAIN_4 needs rank C: even with MAIN_1..3 done it stays unclaimable, and MAIN_5 stays locked behind it
  const done = ["MAIN_1", "MAIN_2", "MAIN_3"].map((questId) => ({ questId, periodKey: "once", progress: 0, claimedAt: NOW }));
  const b = board(p, done);
  assert.equal(entry(b, "MAIN_4").visible, true);
  assert.equal(entry(b, "MAIN_4").claimable, false);
  assert.equal(entry(b, "MAIN_5").visible, false);
});

test("a main quest cannot be claimed before its predecessor, even if its own goal is already met", () => {
  const p = player({ level: 12, rank: "D", className: null }); // MAIN_1 (awaken) not done
  assert.deepEqual(planClaims(QUESTS, { player: p, rows: [], now: NOW }), []);
});

test("quest data is consistent", () => {
  assert.equal(new Set(QUESTS.map((q) => q.id)).size, QUESTS.length);
  for (const q of QUESTS) {
    assert.ok(Number.isInteger(q.xp) && q.xp > 0, q.id);
    assert.ok(["DAILY", "SECONDARY", "MAIN"].includes(q.type), q.id);
    const o = q.objective;
    if (o.kind === "KILL") { assert.ok(o.target > 0, q.id); if (o.monsterId) assert.ok(MONSTERS[o.monsterId], q.id); }
    else if (o.kind === "LEARN_SKILL" || o.kind === "DUNGEON_CLEAR") assert.ok(o.target > 0, q.id);
    else if (o.kind === "LEVEL") assert.ok(o.level > 1, q.id);
    else if (o.kind === "RANK") assert.ok(RANK_ORDER.indexOf(o.rank) > 0, q.id);
    else assert.ok(["AWAKENED", "EVOLVED"].includes(o.kind), q.id);
  }
});
