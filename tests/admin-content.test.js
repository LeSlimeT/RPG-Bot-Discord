import test from "node:test";
import assert from "node:assert/strict";
import { cleanMonster, cleanGear, newContentId } from "../src/systems/admin-content.js";
import { setCustomMonsters, getHuntMonster, huntMonsters, MONSTERS } from "../src/data/monsters.js";
import { setCustomGear, getGear, catalogue } from "../src/data/gear.js";
import { allGear, rollGear, bonusOf, sellValue } from "../src/systems/gear.js";

const monster = { name: "Dragon d'Obsidienne", level: 50, hp: 90000, attack: 400, defense: 120, xp: 20000 };
const gear = { name: "Lame du Néant", description: "Forgée dans le vide.", slot: "WEAPON", tier: 1, requiredLevel: 5, price: 500, bonus: { attack: 9 } };
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };

test("monster input is validated field by field and normalised", () => {
  assert.deepEqual(cleanMonster({ ...monster, name: "  Dragon  " }).name, "Dragon");
  for (const [k, v, c] of [["name", "x", "INVALID_NAME"], ["name", "@everyone", "INVALID_NAME"], ["level", 0, "INVALID_LEVEL"], ["level", 201, "INVALID_LEVEL"],
    ["hp", 0, "INVALID_HP"], ["hp", 1.5, "INVALID_HP"], ["attack", -1, "INVALID_ATTACK"], ["defense", 1e9, "INVALID_DEFENSE"], ["xp", "9", "INVALID_XP"]]) {
    assert.equal(code(() => cleanMonster({ ...monster, [k]: v })), c, `${k}=${v}`);
  }
});

test("gear input: slot, tier, price and at least one positive bonus are required; zero bonuses are dropped", () => {
  assert.deepEqual(cleanGear({ ...gear, bonus: { attack: 9, vitality: 0, perception: null } }).bonus, { attack: 9 });
  for (const [patch, c] of [[{ slot: "HELMET" }, "INVALID_SLOT"], [{ tier: 6 }, "INVALID_TIER"], [{ requiredLevel: 101 }, "INVALID_LEVEL"], [{ price: 0 }, "INVALID_PRICE"],
    [{ bonus: {} }, "INVALID_BONUS"], [{ bonus: { attack: 501 } }, "INVALID_BONUS"], [{ bonus: { attack: 1.5 } }, "INVALID_BONUS"]]) assert.equal(code(() => cleanGear({ ...gear, ...patch })), c, JSON.stringify(patch));
  assert.equal(cleanGear({ ...gear, description: "x".repeat(300) }).description.length, 100);
});

test("created monsters join /hunt, disabled ones leave it but still resolve running fights", () => {
  const n = huntMonsters().length;
  setCustomMonsters([{ id: "c_1", ...monster, enabled: true }, { id: "c_2", ...monster, enabled: false }]);
  assert.equal(huntMonsters().length, n + 1);
  assert.equal(getHuntMonster("c_1").name, monster.name);
  assert.equal(getHuntMonster("c_2"), null);
  assert.equal(getHuntMonster("c_2", { includeDisabled: true }).id, "c_2");
  assert.equal(getHuntMonster("SLIME"), MONSTERS.SLIME);
  assert.equal(getHuntMonster("nope"), null);
});

test("created gear joins the shop and loot pool, behaves like built-in pieces, and stays usable once disabled", () => {
  const n = allGear().length;
  setCustomGear([{ id: "c_g1", ...gear, enabled: true }, { id: "c_g2", ...gear, name: "Ancienne Lame", enabled: false }]);
  assert.equal(allGear().length, n + 1);
  assert.equal(catalogue().some((g) => g.id === "c_g2"), false);
  assert.equal(getGear("c_g2").name, "Ancienne Lame", "owned pieces still resolve");
  assert.equal(getGear("c_g1").bonus.attack, 9);
  assert.equal(bonusOf(getGear("c_g1"), "RARE", 2).attack, Math.round(9 * 1.45) + 2 * Math.max(1, Math.round(9 * 0.15)));
  assert.ok(sellValue(getGear("c_g1"), "COMMON") > 0);
  // level 1 boss drops: weapon tier 1 now has two candidates (built-in and custom), and both can come out
  const seen = new Set();
  for (const r of [0.01, 0.99]) { const rolls = [0.1, 0.0, 0.0, r]; let i = 0; seen.add(rollGear({ level: 1, boss: true }, () => rolls[i++ % 4])?.gearId); }
  assert.ok(seen.has("c_g1") && seen.has("WEAPON_1"), [...seen].join());
  setCustomGear([]);
  assert.equal(getGear("c_g1"), null);
  assert.match(newContentId(), /^c_[0-9a-f]{8}$/);
});
