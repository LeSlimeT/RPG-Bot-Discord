import test from "node:test";
import assert from "node:assert/strict";
import { GEAR, SLOTS, getGear, tierForLevel, TIER_COUNT } from "../src/data/gear.js";
import { bonusOf, gearBonus, upgradeCost, upgradeChance, rollUpgrade, sellValue, rollGear, describeBonus, pieceLabel, attributeLines, attackLabelOf, MAX_UPGRADE, RARITIES } from "../src/systems/gear.js";
import { rollLoot, mergeLoot, describeLoot } from "../src/systems/loot.js";
import { derivePlayer } from "../src/systems/combat.js";

test("catalogue: 3 slots x 5 tiers, unique ids, rising level, bonus and price, with a description", () => {
  assert.equal(Object.keys(GEAR).length, SLOTS.length * TIER_COUNT);
  for (const slot of SLOTS) {
    const tiers = Object.values(GEAR).filter((g) => g.slot === slot).sort((a, b) => a.tier - b.tier);
    assert.equal(tiers.length, TIER_COUNT);
    for (let i = 1; i < tiers.length; i++) {
      assert.ok(tiers[i].requiredLevel > tiers[i - 1].requiredLevel && tiers[i].price > tiers[i - 1].price);
      const key = Object.keys(tiers[i].bonus)[0];
      assert.ok(tiers[i].bonus[key] > tiers[i - 1].bonus[key], `${slot} ${key} grows`);
    }
  }
  for (const g of Object.values(GEAR)) assert.ok(g.description.length > 10, g.id);
  assert.equal(getGear("toString"), null);
  assert.deepEqual(Object.keys(getGear("WEAPON_1").bonus), ["attack"]);
  assert.deepEqual(Object.keys(getGear("ARMOR_1").bonus), ["vitality"]);
  assert.deepEqual(Object.keys(getGear("ACCESSORY_1").bonus), ["perception", "agility"]);
});

test("tier follows the level of the monster", () => {
  assert.deepEqual([1, 9, 10, 25, 30, 39, 40, 100].map(tierForLevel), [1, 1, 2, 3, 4, 4, 5, 5]);
});

test("every upgrade level visibly raises every bonus; chance falls; failure is decided by the rng", () => {
  for (const g of Object.values(GEAR)) for (let u = 0; u < MAX_UPGRADE; u++) {
    for (const k of Object.keys(g.bonus)) assert.ok(bonusOf(g, "COMMON", u + 1)[k] > bonusOf(g, "COMMON", u)[k], `${g.id} +${u}`);
  }
  const chances = Array.from({ length: MAX_UPGRADE }, (_, i) => upgradeChance(i));
  assert.ok(chances.every((c, i) => c > 0 && c <= 1 && (i === 0 || c < chances[i - 1])));
  assert.equal(rollUpgrade(0, () => 0.89), true);
  assert.equal(rollUpgrade(0, () => 0.9), false);
  assert.equal(rollUpgrade(4, () => 0.31), false);
  assert.throws(() => rollUpgrade(MAX_UPGRADE), { code: "MAX_UPGRADE" });
  assert.equal(rollUpgrade(4, () => 0.4, 0.15), true, "crystal lifts 30% to 45%");
  assert.equal(upgradeChance(0, 0.15), 0.95, "never certain");
  assert.equal(upgradeChance(1), 0.75);
});

test("bonus is whole attribute points, grows with rarity and upgrades; unknown pieces are ignored", () => {
  const w = getGear("WEAPON_2");
  assert.equal(bonusOf(w, "COMMON").attack, 7);
  assert.equal(bonusOf(w, "EPIC").attack, 13);
  assert.equal(bonusOf(w, "COMMON", 5).attack, 12);
  for (const g of Object.values(GEAR)) for (const r of Object.keys(RARITIES)) for (let u = 0; u <= MAX_UPGRADE; u++) {
    for (const v of Object.values(bonusOf(g, r, u))) assert.ok(Number.isInteger(v) && v >= 1, `${g.id} ${r} +${u}`);
  }
  assert.deepEqual(gearBonus([{ gearId: "WEAPON_2", rarity: "COMMON", upgrade: 0 }, { gearId: "ARMOR_1", rarity: "COMMON", upgrade: 0 }, { gearId: "GONE", rarity: "COMMON" }, { gearId: "ARMOR_1", rarity: "NOPE" }]),
    { attack: 7, vitality: 3, perception: 0, agility: 0 });
  assert.deepEqual(gearBonus(undefined), { attack: 0, vitality: 0, perception: 0, agility: 0 });
  assert.equal(describeBonus(bonusOf(getGear("ACCESSORY_1"), "COMMON")), "+2 Perception, +2 Agilité");
  assert.equal(describeBonus({ attack: 5 }, "Force"), "+5 Force");
  assert.equal(describeBonus({ attack: 5 }), "+5 attribut d'attaque");
  assert.equal(pieceLabel(w, "RARE", 2), "Lame d'acier [Rare] +2");
});

test("the weapon boosts the class attack attribute; equipment shows as 'Force 12 (+5)'", () => {
  const warrior = { className: "WARRIOR", strength: 7, agility: 5, intelligence: 5, vitality: 5, perception: 5 };
  const mage = { ...warrior, className: "MAGE" };
  const rows = [{ gearId: "WEAPON_1", rarity: "COMMON", upgrade: 0 }, { gearId: "ACCESSORY_1", rarity: "COMMON", upgrade: 0 }];
  assert.deepEqual(attributeLines(warrior, rows), ["Force 10 (+3)", "Agilité 7 (+2)", "Perception 7 (+2)"]);
  assert.deepEqual(attributeLines(mage, rows), ["Agilité 7 (+2)", "Intelligence 8 (+3)", "Perception 7 (+2)"]);
  assert.deepEqual(attributeLines({ ...warrior, className: null }, rows.slice(0, 1)), ["Force 10 (+3)"], "unawakened players default to Force");
  assert.deepEqual(attributeLines(warrior, []), []);
  assert.equal(attackLabelOf("WARRIOR"), "Force");
  assert.equal(attackLabelOf("SNIPER"), "Agilité", "evolved classes follow their base class");
  assert.equal(attackLabelOf(null), undefined);
});

test("equipment feeds the combat stats through attributes", () => {
  const p = { level: 5, strength: 10, agility: 5, intelligence: 5, vitality: 5, perception: 5, maxHp: 100, maxMp: 50 };
  const plain = derivePlayer(p, "WARRIOR", []);
  const geared = derivePlayer(p, "WARRIOR", [], { attack: 3, vitality: 3, perception: 2, agility: 2 });
  assert.equal(geared.power, plain.power + 3 * 3, "+3 Force = +9 power");
  assert.equal(geared.defense, plain.defense + 3 * 2, "+3 Vitalité = +6 defense");
  assert.ok(Math.abs(geared.critChance - plain.critChance - 0.02) < 1e-9);
  assert.ok(Math.abs(geared.dodgeChance - plain.dodgeChance - 0.01) < 1e-9);
  const assassin = derivePlayer(p, "ASSASSIN", [], { attack: 3, agility: 2 });
  assert.equal(assassin.power, derivePlayer(p, "ASSASSIN", []).power + 5 * 3, "an agility class gains from both bonuses");
  assert.equal(derivePlayer(p, "WARRIOR", [], { perception: 500 }).critChance, 0.75, "crit stays capped");
  assert.equal(derivePlayer(p, "WARRIOR", [], { agility: 500 }).dodgeChance, 0.3, "dodge stays capped");
  assert.deepEqual(derivePlayer(p, "WARRIOR", [], undefined), plain);
});

test("upgrades cost more each level, stop at the maximum, and never pay for themselves", () => {
  const w = getGear("WEAPON_3");
  const costs = Array.from({ length: MAX_UPGRADE }, (_, i) => upgradeCost(w, i));
  assert.deepEqual(costs, [900, 2700, 8100, 24300, 72900]);
  for (const bad of [MAX_UPGRADE, -1, 1.5, "1"]) assert.throws(() => upgradeCost(w, bad), { code: "MAX_UPGRADE" });
  assert.ok(sellValue(w, "COMMON") < w.price, "sell < buy");
  assert.ok(sellValue(w, "EPIC") > sellValue(w, "COMMON"));
  assert.ok(Object.keys(RARITIES).length === 4);
});

test("drops: bosses drop uncommon-to-epic pieces of the monster's tier, ordinary wins rarely drop common ones", () => {
  assert.equal(rollGear({ level: 5, boss: true }, () => 0.9), null);
  assert.deepEqual(rollGear({ level: 35, boss: true }, () => 0.1), { gearId: "WEAPON_4", rarity: "UNCOMMON" });
  const seq = (...v) => { let i = 0; return () => v[i++]; };
  assert.deepEqual(rollGear({ level: 5, boss: true }, seq(0.1, 0.5, 0.7)), { gearId: "ARMOR_1", rarity: "RARE" });
  assert.equal(rollGear({ level: 5, boss: true }, seq(0.1, 0.99, 0.95)).rarity, "EPIC");
  assert.deepEqual(rollGear({ level: 5 }, seq(0.01, 0.99)), { gearId: "ACCESSORY_1", rarity: "COMMON" });
  assert.equal(rollGear({ level: 5 }, () => 0.05), null);
});

test("loot carries gear through merging and display", () => {
  const loot = rollLoot({ xp: 1000, boss: true, level: 35 }, () => 0.1);
  assert.equal(loot.gear.length, 1);
  assert.ok(describeLoot(loot).some((l) => l.startsWith("⚔️ Lame des abysses [Inhabituel]")));
  assert.equal(mergeLoot([loot, { gold: 1, items: [] }]).gear.length, 1);
});

import { statRole, classAdvice, statGuide } from "../src/systems/stats-guide.js";
import { STATS } from "../src/systems/progression.js";
import { CLASS_DEFS } from "../src/data/classes.js";

test("every attribute is explained for the player's class, without naming any class", () => {
  const classNames = [...Object.values(CLASS_DEFS).map((c) => c.name), "Guerrier", "Assassin", "Archer", "Mage", "Invocateur", "Nécromancien"];
  for (const id of [...Object.keys(CLASS_DEFS), "SNIPER", null]) {
    const guide = statGuide(id);
    for (const label of Object.values(STATS)) assert.ok(guide.includes(`**${label}**`));
    for (const name of classNames) assert.ok(!guide.includes(name), `${id}: guide must not name ${name}`);
  }
  assert.match(statRole("strength", "WARRIOR"), /attribut d'attaque/);
  assert.match(statRole("agility", "ASSASSIN"), /attribut d'attaque.*esquive/);
  assert.match(statRole("intelligence", "MAGE"), /attribut d'attaque.*MP/);
  assert.match(statRole("strength", "MAGE"), /Aucun effet en combat/);
  assert.match(statRole("agility", "WARRIOR"), /Esquive/);
  assert.match(statRole("strength", null), /selon la classe/);
  assert.match(statRole("vitality", null), /Défense/);
  assert.match(classAdvice("WARRIOR"), /Force/);
  assert.match(classAdvice("MAGE"), /Intelligence/);
  assert.match(classAdvice("ASSASSIN"), /Agilité.*Perception/);
  assert.match(classAdvice("SNIPER"), /Agilité/, "evolved classes follow their base class");
  assert.match(classAdvice(null), /\/awaken/);
  for (const id of Object.keys(CLASS_DEFS)) assert.match(classAdvice(id), /\*\*.*\*\* : l'essentiel en/);
});
