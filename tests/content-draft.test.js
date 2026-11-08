import test from "node:test";
import assert from "node:assert/strict";
import { monsterDefaults, newDraft, applyPick, setBonus, applyText, MONSTER_LEVELS, REQUIRED_LEVELS, CLEAR_XP, saveDraft, loadDraft, dropDraft } from "../src/systems/content-draft.js";
import { cleanMonster, cleanGear, cleanDungeon } from "../src/systems/admin-content.js";

const code = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };

test("monster stats follow the level and match the built-in monsters", () => {
  assert.deepEqual(monsterDefaults(10), { hp: 800, attack: 38, defense: 12, xp: 480 });
  assert.deepEqual(monsterDefaults(50), { hp: 5700, attack: 215, defense: 80, xp: 9000 });
  assert.equal(monsterDefaults(1).hp, 80);
  let last = 0;
  for (const l of MONSTER_LEVELS) { const hp = monsterDefaults(l).hp; assert.ok(hp > last, `hp grows at level ${l}`); last = hp; }
  for (const l of MONSTER_LEVELS) cleanMonster({ name: "Test", level: l, ...monsterDefaults(l) }); // every offered level is valid
});

test("choosing a level recomputes the monster; the text modal edits each number on its own", () => {
  let d = applyPick("monster", newDraft("monster"), "level", "30");
  assert.equal(d.hp, 2400);
  d = applyText("monster", d, { name: "Dragon", attack: "400", defense: "120", hp: "9000", xp: "700" });
  assert.deepEqual([d.name, d.attack, d.defense, d.hp, d.xp], ["Dragon", 400, 120, 9000, 700]);
  assert.equal(code(() => applyPick("monster", d, "level", "31")), "INVALID_FORMAT");
  assert.equal(code(() => applyText("monster", d, { name: "x", attack: "4,5", defense: "1", hp: "1", xp: "1" })), "INVALID_FORMAT");
});

test("gear: tier suggests level and price, bonuses are set one stat at a time", () => {
  let d = applyPick("gear", newDraft("gear"), "tier", "3");
  assert.deepEqual([d.requiredLevel, d.price], [20, 1800]);
  d = applyPick("gear", d, "slot", "ARMOR");
  assert.equal(d.price, 1440);
  d = setBonus(setBonus(d, "vitality", 13), "agility", 4);
  assert.deepEqual(d.bonus, { vitality: 13, agility: 4 });
  assert.deepEqual(setBonus(d, "agility", 0).bonus, { vitality: 13 });
  assert.equal(code(() => setBonus(d, "luck", 1)), "INVALID_BONUS");
  assert.equal(code(() => setBonus(d, "attack", 501)), "INVALID_BONUS");
  assert.equal(code(() => cleanGear({ ...d, name: "Cotte", bonus: {} })), "INVALID_BONUS");
  cleanGear({ ...applyText("gear", d, { name: "Cotte", price: "1500", description: "" }) });
});

test("dungeon: every drop-down value is valid input, the pool holds 3 monsters at most and merges across pages", () => {
  for (const l of REQUIRED_LEVELS) assert.equal(code(() => cleanDungeon({ name: "Antre", rank: "E", requiredLevel: l, rooms: 3, clearXp: 0, pool: ["a"], boss: "a" }, () => true)), null);
  for (const x of CLEAR_XP) cleanDungeon({ name: "Antre", rank: "E", requiredLevel: 1, rooms: 3, clearXp: x, pool: ["a"], boss: "a" }, () => true);
  let d = newDraft("dungeon");
  d = applyPick("dungeon", d, "pool", ["a", "b"], { pageIds: ["a", "b", "c"] });
  d = applyPick("dungeon", d, "pool", ["z"], { pageIds: ["z", "y"] }); // another page keeps the first page's choices
  assert.deepEqual(d.pool, ["a", "b", "z"]);
  assert.equal(code(() => applyPick("dungeon", d, "pool", ["z", "y"], { pageIds: ["z", "y"] })), "INVALID_POOL");
  d = applyPick("dungeon", applyPick("dungeon", d, "rank", "C"), "rooms", "5");
  assert.deepEqual([d.rank, d.rooms], ["C", 5]);
  assert.equal(code(() => applyPick("dungeon", d, "rank", "SSS")), "INVALID_FORMAT");
  assert.equal(code(() => applyPick("dungeon", d, "rooms", "9")), "INVALID_FORMAT");
});

test("drafts expire and are private to one admin and one kind", () => {
  saveDraft("u1", "monster", { draft: { a: 1 } }, 1000);
  assert.deepEqual(loadDraft("u1", "monster", 1000 + 60_000).draft, { a: 1 });
  assert.equal(loadDraft("u2", "monster", 2000), null);
  assert.equal(loadDraft("u1", "gear", 2000), null);
  assert.equal(loadDraft("u1", "monster", 1000 + 31 * 60_000), null);
  saveDraft("u1", "gear", { draft: {} }, 5000); dropDraft("u1", "gear");
  assert.equal(loadDraft("u1", "gear", 5001), null);
});
