import test from "node:test";
import assert from "node:assert/strict";
import { CLASS_DEFS, ADVANCED_CLASSES, getClass, getClassName, getSkillTree, EVOLUTION_LEVEL, MONARCH_LEVEL, MONARCHS } from "../src/data/classes.js";
import { TALENTS, getTalent, describeTalent, talentFactor } from "../src/data/talents.js";
import { derivePlayer } from "../src/systems/combat.js";
import { CLASS_BY_DIE, rollAwakening, skillPointsTotal, checkLearn, pointsSpent, levelCost, freePoints } from "../src/systems/awakening.js";

test("every base class evolves into a defined advanced class and all skill ids are unique", () => {
  const ids = new Set();
  for (const [id, def] of Object.entries(CLASS_DEFS)) {
    assert.equal(ADVANCED_CLASSES[def.evolvesTo].base, id);
    assert.equal(def.skills.length, 5);
    for (const s of getSkillTree(id)) ids.add(s.id);
  }
  assert.equal(ids.size, 36); // 5 skills + the Monarch power per base class
});
test("the class die reaches every base class exactly once, the higher the better", () => {
  assert.deepEqual([...CLASS_BY_DIE].sort(), Object.keys(CLASS_DEFS).sort());
  const rolls = Array.from({ length: 6 }, (_, i) => rollAwakening(() => i)); // rng(6) = i -> die i+1 for all three dice
  assert.deepEqual(rolls.map((r) => r.classDie), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(rolls.map((r) => r.classId), CLASS_BY_DIE);
  assert.ok(rolls.every((r) => getClass(r.classId).tier === 1));
});
test("two talent dice reach every talent, 7 is the most likely total", () => {
  const seen = new Set(); const counts = {};
  for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) {
    const seq = [0, a, b]; let i = 0;
    const r = rollAwakening(() => seq[i++]);
    seen.add(r.talentId); counts[r.talentDice[0] + r.talentDice[1]] = (counts[r.talentDice[0] + r.talentDice[1]] ?? 0) + 1;
    assert.ok(r.talentId && TALENTS[r.talentId].sum === r.talentDice[0] + r.talentDice[1]);
  }
  assert.equal(seen.size, 11);
  assert.equal(Math.max(...Object.values(counts)), counts[7]);
  assert.equal(counts[2], 1);
});
test("talents change attributes by a percentage, every talent is explained, none is neutral", () => {
  for (const [id, t] of Object.entries(TALENTS)) {
    assert.ok(t.name && t.lore && describeTalent(t).length > 0, id);
    assert.ok(Object.values(t.mods).some((v) => v !== 0), id);
    assert.deepEqual(getTalent(id).id, id);
  }
  assert.equal(describeTalent(TALENTS.HOT_BLOOD), "Force +15 % • Vitalité −10 %");
  assert.equal(talentFactor("HOT_BLOOD", "strength"), 1.15);
  assert.equal(talentFactor("HOT_BLOOD", "agility"), 1);
  assert.equal(talentFactor(null, "strength"), 1);
  assert.equal(talentFactor("NOPE", "strength"), 1);
  assert.ok(Object.values(TALENTS).some((t) => Object.values(t.mods).some((v) => v < 0)), "maluses exist");
});
test("a talent feeds the combat stats", () => {
  const p = { strength: 20, agility: 5, intelligence: 5, vitality: 10, perception: 5, level: 1, maxHp: 100, maxMp: 50 };
  const base = derivePlayer(p, "WARRIOR", []), cursed = derivePlayer({ ...p, talentId: "HOT_BLOOD" }, "WARRIOR", []);
  assert.equal(base.power, 20 * 3 + 2);
  assert.equal(cursed.power, 23 * 3 + 2); // 20 * 1.15
  assert.equal(cursed.defense, 9 * 2 + 1); // 10 * 0.9
});
test("advanced classes share their base class tree; unknown classes have none", () => {
  assert.deepEqual(getSkillTree("BERSERKER"), getSkillTree("WARRIOR"));
  assert.equal(getClass("BERSERKER").tier, 2);
  assert.deepEqual(getSkillTree(null), []);
  assert.equal(getClassName(null), "Non éveillée");
});
test("skill points grow with level", () => {
  assert.deepEqual([1, 2, 5, 30].map(skillPointsTotal), [0, 5, 10, 75]);
});
test("learning rules: level, prerequisite, evolution, points and max level", () => {
  const tree = getSkillTree("WARRIOR");
  const [s1, s2, s3, s4, s5] = tree;
  const ctx = (o) => ({ level: 40, tier: 2, skill: s1, current: {}, totalPoints: 100, tree, ...o });
  assert.equal(checkLearn(ctx({})), null);
  assert.equal(checkLearn(ctx({ level: 1, skill: s2, current: { [s1.id]: 1 } })), "SKILL_LOCKED_LEVEL");
  // strict chain: skipping a slot is refused
  assert.equal(checkLearn(ctx({ skill: s2 })), "SKILL_LOCKED_PREREQ");
  assert.equal(checkLearn(ctx({ skill: s3, current: { [s1.id]: 1 } })), "SKILL_LOCKED_PREREQ");
  assert.equal(checkLearn(ctx({ skill: s3, current: { [s1.id]: 1, [s2.id]: 1 } })), null);
  assert.equal(checkLearn(ctx({ skill: s4, current: { [s1.id]: 1, [s2.id]: 1 } })), "SKILL_LOCKED_PREREQ");
  assert.equal(checkLearn(ctx({ skill: s5, tier: 1, level: EVOLUTION_LEVEL, current: { [s4.id]: 1 } })), "SKILL_LOCKED_EVOLUTION");
  assert.equal(checkLearn(ctx({ current: { [s1.id]: 5 } })), "SKILL_MAXED");
});
test("skills cost different amounts and each level costs 1.5x the previous one, always in whole points", () => {
  const tree = getSkillTree("MAGE");
  assert.deepEqual(tree.map((s) => s.pointCost), [1, 2, 3, 5, 4, 6]);
  const current = { [tree[0].id]: 2, [tree[1].id]: 1 };
  assert.deepEqual([1, 2, 3, 4, 5].map((l) => levelCost(tree[0], l)), [1, 2, 3, 4, 6]); // 1, 1.5, 2.25, 3.4, 5.06 rounded up
  assert.deepEqual([1, 2, 3, 4, 5].map((l) => levelCost(tree[3], l)), [5, 8, 12, 17, 26]);
  for (const s of tree) for (let l = 1; l <= 5; l++) assert.ok(Number.isInteger(levelCost(s, l)) && levelCost(s, l) >= 1);
  assert.equal(pointsSpent(current, tree), (1 + 2) + 2); // skill 1 at level 2, skill 2 at level 1
  const ctx = { level: 40, tier: 2, skill: tree[2], current, tree };
  assert.equal(checkLearn({ ...ctx, totalPoints: 7 }), "NO_SKILL_POINTS"); // 5 spent + 3 > 7
  assert.equal(checkLearn({ ...ctx, totalPoints: 8 }), null);
  assert.equal(freePoints(2, { [tree[0].id]: 5 }, tree), 0, "free points never go negative");
});

test("the Monarch tier: second evolution chain, a sixth power locked to tier 3, payable with a base MP pool", () => {
  for (const [id, def] of Object.entries(CLASS_DEFS)) {
    const advanced = getClass(def.evolvesTo), monarch = getClass(advanced.evolvesTo);
    assert.equal(MONARCHS[monarch.id].base, id);
    assert.deepEqual([getClass(id).tier, advanced.tier, monarch.tier], [1, 2, 3]);
    assert.equal(monarch.evolvesTo, null, "Monarch is the final rank");
    assert.deepEqual(getSkillTree(monarch.id), getSkillTree(id));
    const power = getSkillTree(id)[5];
    assert.ok(power.monarchOnly && power.type === "monarch" && power.minLevel === MONARCH_LEVEL && power.manaCost <= 50 && power.cooldown > 0);
    const tree = getSkillTree(id), current = Object.fromEntries(tree.slice(0, 5).map((t) => [t.id, 1]));
    const ctx = { level: 70, skill: power, current, totalPoints: 999, tree };
    assert.equal(checkLearn({ ...ctx, tier: 2 }), "SKILL_LOCKED_MONARCH");
    assert.equal(checkLearn({ ...ctx, tier: 3 }), null);
    assert.equal(checkLearn({ ...ctx, tier: 3, level: 59 }), "SKILL_LOCKED_LEVEL");
  }
});
