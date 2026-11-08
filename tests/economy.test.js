import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS, POTIONS, getItem, potionAmount, describeHeal } from "../src/data/items.js";
import { rollLoot, mergeLoot, describeLoot, priceOf, MAX_PURCHASE } from "../src/systems/loot.js";
import { healed } from "../src/systems/health.js";
import { QUESTS } from "../src/data/quests.js";
import { derivePlayer, newCombatState, resolveTurn, combatId, parseCombatId } from "../src/systems/combat.js";

test("item catalogue is consistent: potions heal a valid share, are priced, and keep a stable slot order", () => {
  assert.deepEqual(POTIONS.map((p) => p.id), ["HP_S", "HP_M", "HP_L"]);
  for (const i of POTIONS) {
    assert.ok(Number.isInteger(i.heal) && i.heal > 0 && Number.isInteger(i.price) && i.price > 0, i.id);
    assert.equal(ITEMS[i.id], i);
  }
  assert.ok(POTIONS[0].price < POTIONS[1].price && POTIONS[1].price < POTIONS[2].price);
  assert.equal(getItem("toString"), null);
});

test("normal wins pay gold and sometimes a minor potion; boss wins always drop a potion", () => {
  assert.deepEqual(rollLoot({ xp: 100 }, () => 0.99), { gold: 40, items: [], gear: [] });
  assert.deepEqual(rollLoot({ xp: 100 }, () => 0.1), { gold: 40, items: [{ id: "HP_S", qty: 1 }], gear: [] });
  assert.deepEqual(rollLoot({ xp: 1000, boss: true }, () => 0.9), { gold: 400, items: [{ id: "HP_M", qty: 1 }], gear: [] });
  assert.deepEqual(rollLoot({ xp: 1000, boss: true }, () => 0.9).items.map((i) => i.id), ["HP_M"]);
  assert.deepEqual(rollLoot({ xp: 1000, boss: true }, () => 0.1).items.map((i) => i.id), ["HP_M", "HP_L", "CRYSTAL_UP"]);
  assert.equal(rollLoot({ xp: 1 }, () => 0.9).gold, 1, "never pays zero gold");
});

test("loot merging and display", () => {
  const merged = mergeLoot([{ gold: 10, items: [{ id: "HP_S", qty: 1 }] }, { gold: 5, items: [{ id: "HP_S", qty: 2 }, { id: "HP_M", qty: 1 }] }]);
  assert.deepEqual(merged, { gold: 15, items: [{ id: "HP_S", qty: 3 }, { id: "HP_M", qty: 1 }], gear: [] });
  assert.deepEqual(describeLoot(merged), ["💰 +15 or", "🧪 Potion de soin mineure ×3", "🧪 Potion de soin ×1"]);
});

test("purchases are validated and priced; client input is never trusted", () => {
  assert.equal(priceOf("HP_M", 3).cost, 600);
  for (const bad of ["", "toString", "NOPE", undefined]) assert.throws(() => priceOf(bad, 1), { code: "INVALID_ITEM" });
  for (const q of [0, -1, 1.5, MAX_PURCHASE + 1, "2", NaN, undefined]) assert.throws(() => priceOf("HP_S", q), { code: "INVALID_QUANTITY" });
});

test("every quest pays gold and a potion that exist", () => {
  for (const q of QUESTS) {
    assert.ok(Number.isInteger(q.gold) && q.gold > 0, q.id);
    assert.ok(q.items.length === 1 && getItem(q.items[0].id), q.id);
  }
  assert.equal(QUESTS.find((q) => q.type === "MAIN").items[0].id, "HP_M");
});

const base = { level: 1, strength: 5, agility: 5, intelligence: 5, vitality: 5, perception: 5, maxHp: 100, maxMp: 50 };
const stats = derivePlayer(base, "WARRIOR", []);
const monster = { id: "M", name: "Test", hp: 1000, attack: 20, defense: 0, xp: 10 };
const rng = () => 0.5;

test("a potion heals a share of max HP, then the enemy still acts; at full HP it is refused", () => {
  const state = newCombatState(stats, monster);
  assert.throws(() => resolveTurn({ stats, monster, learned: [] }, state, { type: "potion", amount: 50 }, rng), { code: "HP_FULL" });
  state.player.hp = 20;
  const r = resolveTurn({ stats, monster, learned: [] }, state, { type: "potion", amount: 50 }, rng);
  assert.ok(r.events.some((e) => e.t === "heal" && e.amount === 50));
  assert.ok(r.events.some((e) => e.t === "enemy_hit"), "drinking costs the turn");
  assert.equal(r.state.player.hp, 70 - r.events.find((e) => e.t === "enemy_hit").dmg);
  assert.equal(state.player.hp, 20, "input state is not mutated");
});

test("a potion action without a server-supplied heal is invalid", () => {
  const state = newCombatState(stats, monster); state.player.hp = 10;
  for (const action of [{ type: "potion" }, { type: "potion", slot: 1 }, { type: "potion", amount: 0 }, { type: "potion", amount: -1 }, { type: "potion", heal: 0.5 }]) {
    assert.throws(() => resolveTurn({ stats, monster, learned: [] }, state, action, rng), { code: "INVALID_ACTION" });
  }
});

test("potion button ids round-trip and tampered ones are rejected", () => {
  assert.deepEqual(parseCombatId(combatId("abc", 3, "p2")), { sessionId: "abc", turn: 3, action: { type: "potion", slot: 2 } });
  for (const bad of ["combat:abc:1:p0", "combat:abc:1:p4", "combat:abc:1:p1:x", "combat:abc:1:potion"]) assert.equal(parseCombatId(bad), null, bad);
});

test("healing never exceeds max HP", () => {
  assert.equal(healed(90, 100, 30), 100);
  assert.equal(healed(0, 100, 200), 100);
  assert.equal(healed(10, 100, 30), 40);
});

test("potions heal fixed amounts; a rare potion can use a share of max HP instead", () => {
  assert.equal(potionAmount(ITEMS.HP_M, 999), 80);
  assert.equal(potionAmount({ healPct: 0.5 }, 400), 200);
  assert.equal(describeHeal(ITEMS.HP_S), "+30 PV");
  assert.equal(describeHeal({ healPct: 0.5 }), "+50 % PV max");
});
