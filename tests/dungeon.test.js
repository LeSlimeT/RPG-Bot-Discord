import test from "node:test";
import assert from "node:assert/strict";
import { DUNGEONS, DUNGEON_MONSTERS, getMonsterById } from "../src/data/dungeons.js";
import { MONSTERS } from "../src/data/monsters.js";
import { REST, generateRooms, isBossRoom, applyRest, nextRoom, roomLabel } from "../src/systems/dungeon.js";
import { derivePlayer, newCombatState } from "../src/systems/combat.js";

const dungeon = { rooms: 3, pool: ["SLIME", "GOBLIN"], boss: "SLIME_KING" };

test("a generated run has fight rooms from the pool, then one rest room, then the boss", () => {
  const rooms = generateRooms(dungeon, () => 0);
  assert.deepEqual(rooms, ["SLIME", "SLIME", "SLIME", REST, "SLIME_KING"]);
  assert.deepEqual(generateRooms(dungeon, () => 0.99).slice(0, 3), ["GOBLIN", "GOBLIN", "GOBLIN"]);
  const random = generateRooms(dungeon);
  assert.equal(random.length, 5);
  assert.ok(random.slice(0, 3).every((id) => dungeon.pool.includes(id)));
  assert.equal(isBossRoom(random, 4), true);
  assert.equal(isBossRoom(random, 2), false);
});

test("clearing the room before the rest crosses it automatically; elsewhere it advances by one", () => {
  const rooms = ["A", "B", "C", REST, "BOSS"];
  assert.deepEqual(nextRoom(rooms, 0), { index: 1, rested: false });
  assert.deepEqual(nextRoom(rooms, 2), { index: 4, rested: true });
});

test("rest heals 40% of max HP without exceeding it; room numbers skip the rest room", () => {
  assert.equal(applyRest(10, 100), 50);
  assert.equal(applyRest(90, 100), 100);
  const rooms = ["A", "B", "C", REST, "BOSS"];
  assert.deepEqual(roomLabel(rooms, 1), { room: 2, total: 4, boss: false });
  assert.deepEqual(roomLabel(rooms, 4), { room: 4, total: 4, boss: true });
});

test("HP and MP carry over between rooms, capped at the maximums", () => {
  const stats = derivePlayer({ level: 1, strength: 5, agility: 5, intelligence: 5, vitality: 5, perception: 5, maxHp: 100, maxMp: 50 }, "WARRIOR", []);
  const m = MONSTERS.SLIME;
  assert.deepEqual(newCombatState(stats, m).player, { hp: 100, mp: 50, cd: {} });
  assert.deepEqual(newCombatState(stats, m, { hp: 37, mp: 12 }).player, { hp: 37, mp: 12, cd: {} });
  assert.deepEqual(newCombatState(stats, m, { hp: 999, mp: 999 }).player, { hp: 100, mp: 50, cd: {} });
});

test("dungeon data is consistent: known monsters, unique ids, rising level requirements", () => {
  const levels = Object.values(DUNGEONS).map((d) => d.requiredLevel);
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
  for (const id of Object.keys(DUNGEON_MONSTERS)) assert.ok(!MONSTERS[id], `${id} clashes with a hunt monster`);
  for (const d of Object.values(DUNGEONS)) {
    assert.ok(d.rooms >= 1 && d.clearXp > 0, d.id);
    assert.ok(d.pool.every((id) => MONSTERS[id]), d.id);
    assert.ok(DUNGEON_MONSTERS[d.boss], d.id);
    assert.equal(getMonsterById(d.boss).id, d.boss);
  }
  assert.equal(getMonsterById("NOPE"), null);
});
