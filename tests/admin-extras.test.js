import test from "node:test";
import assert from "node:assert/strict";
import { SETTINGS, setting, loadSettings, cleanSetting } from "../src/data/settings.js";
import { rollLoot, priceOf, shopPrice } from "../src/systems/loot.js";
import { rollGear } from "../src/systems/gear.js";
import { recoveredHp } from "../src/systems/health.js";
import { cooldownLeft } from "../src/systems/world-event.js";
import { cleanDungeon } from "../src/systems/admin-content.js";
import { setCustomDungeons, getDungeon, allDungeons, getMonsterById, DUNGEONS } from "../src/data/dungeons.js";
import { setCustomMonsters } from "../src/data/monsters.js";

const code = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };

test("settings default to the shipped values, validate their bounds, and ignore stale rows", () => {
  assert.equal(setting("loot.gold_rate"), 0.4);
  assert.equal(code(() => cleanSetting("nope", 1)), "UNKNOWN_SETTING");
  for (const v of [-1, 6, NaN, "2", Infinity]) assert.equal(code(() => cleanSetting("loot.gold_rate", v)), "INVALID_VALUE", String(v));
  loadSettings([{ key: "loot.gold_rate", value: 1 }, { key: "removed.setting", value: 5 }, { key: "shop.price_mult", value: 999 }]);
  assert.equal(setting("loot.gold_rate"), 1);
  assert.equal(setting("shop.price_mult"), 1, "an out-of-range stored value falls back to the default");
  loadSettings([]);
  assert.equal(setting("loot.gold_rate"), 0.4);
});

test("settings really drive loot, prices, regeneration and the world-boss cooldown", () => {
  loadSettings([{ key: "loot.gold_rate", value: 1 }, { key: "loot.gear_normal", value: 1 }, { key: "loot.gear_boss", value: 0 }, { key: "loot.crystal_boss", value: 0 },
    { key: "shop.price_mult", value: 2 }, { key: "hp.regen_pct", value: 0.1 }, { key: "world.cooldown_min", value: 1 }]);
  assert.equal(rollLoot({ xp: 100 }, () => 0.5).gold, 100);
  assert.ok(rollGear({ level: 1 }, () => 0.5), "gear always drops at 100 %");
  assert.equal(rollGear({ level: 1, boss: true }, () => 0.0), null, "gear never drops at 0 %");
  assert.equal(rollLoot({ xp: 100, boss: true }, () => 0.0).items.some((i) => i.id === "CRYSTAL_UP"), false);
  assert.equal(shopPrice(60), 120);
  assert.equal(priceOf("HP_S", 3).cost, 360);
  assert.equal(recoveredHp({ hp: 10, maxHp: 100, since: 0 }, 60_000), 20);
  assert.equal(cooldownLeft(new Date(0), new Date(30_000)), 30_000);
  loadSettings([]);
  assert.equal(priceOf("HP_S", 1).cost, 60);
});

test("dungeon input: pool of 1-3 known monsters, a known boss, bounded numbers", () => {
  const knows = (id) => ["SLIME", "GOBLIN", "OGRE"].includes(id);
  const ok = { name: "Tour Sombre", rank: "C", requiredLevel: 12, rooms: 4, pool: ["SLIME", "SLIME", "GOBLIN"], boss: "OGRE", clearXp: 900 };
  assert.deepEqual(cleanDungeon(ok, knows).pool, ["SLIME", "GOBLIN"], "duplicates collapse");
  for (const [patch, c] of [[{ pool: [] }, "INVALID_POOL"], [{ pool: ["X"] }, "INVALID_POOL"], [{ pool: ["SLIME", "GOBLIN", "OGRE", "SLIME2"] }, "INVALID_POOL"], [{ boss: "X" }, "INVALID_BOSS"],
    [{ rank: "Z" }, "INVALID_RANK"], [{ rooms: 9 }, "INVALID_ROOMS"], [{ rooms: 0 }, "INVALID_ROOMS"], [{ requiredLevel: 0 }, "INVALID_LEVEL"], [{ clearXp: -1 }, "INVALID_XP"], [{ name: "@a" }, "INVALID_NAME"]]) {
    assert.equal(code(() => cleanDungeon({ ...ok, ...patch }, knows)), c, JSON.stringify(patch));
  }
});

test("created dungeons join the list; disabled ones leave it but resolve for runs; monsters resolve from every catalogue", () => {
  const n = allDungeons().length;
  setCustomMonsters([{ id: "c_m", name: "Dragon", level: 9, hp: 1, attack: 1, defense: 0, xp: 1, enabled: false }]);
  setCustomDungeons([{ id: "c_d1", name: "A", rank: "E", requiredLevel: 1, rooms: 1, pool: ["SLIME"], boss: "c_m", clearXp: 5, enabled: true }, { id: "c_d2", name: "B", rank: "E", requiredLevel: 1, rooms: 1, pool: ["SLIME"], boss: "SLIME_KING", clearXp: 5, enabled: false }]);
  assert.equal(allDungeons().length, n + 1);
  assert.equal(getDungeon("c_d2"), null);
  assert.equal(getDungeon("c_d2", { includeDisabled: true }).name, "B");
  assert.equal(getDungeon("SLIME_CAVE"), DUNGEONS.SLIME_CAVE);
  assert.equal(getMonsterById("c_m").name, "Dragon", "a disabled boss still resolves for rooms already generated");
  assert.equal(getMonsterById("SLIME_KING").id, "SLIME_KING");
  assert.equal(getMonsterById("nope"), null);
  assert.ok(Object.keys(SETTINGS).length >= 7);
});
