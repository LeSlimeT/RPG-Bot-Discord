import { randomInt } from "node:crypto";
import { MAX_SKILL_LEVEL } from "../data/classes.js";
import { talentForSum } from "../data/talents.js";

// Awakening: one die picks the class (the higher, the better), two dice pick the talent (total 2..12).
// rng is injectable so the draws can be tested; the default is cryptographically random.
export const CLASS_BY_DIE = Object.freeze(["SUMMONER", "WARRIOR", "ARCHER", "ASSASSIN", "MAGE", "NECROMANCER"]);
export const rollDie = (rng = randomInt) => rng(6) + 1;
export function rollAwakening(rng = randomInt) {
  const classDie = rollDie(rng), talentDice = [rollDie(rng), rollDie(rng)];
  return { classDie, classId: CLASS_BY_DIE[classDie - 1], talentDice, talentId: talentForSum(talentDice[0] + talentDice[1]) };
}

// SKILL_POINTS_PER_STEP points every 2 levels (250 at level 100); points spent = sum of all learned skill levels.
export const SKILL_POINTS_PER_STEP = 5;
export const skillPointsTotal = (level) => Math.floor(level / 2) * SKILL_POINTS_PER_STEP;

// Each level of a skill costs 1.5x the previous one, rounded up so a cost is always a whole number of points.
// `pointCost` is the cost of level 1; `level` is the level being bought (1..MAX_SKILL_LEVEL).
export const SKILL_COST_GROWTH = 1.5;
export const levelCost = (skill, level) => Math.ceil(skill.pointCost * SKILL_COST_GROWTH ** (level - 1));
export const skillSpent = (skill, owned) => {
  let sum = 0;
  for (let l = 1; l <= owned; l++) sum += levelCost(skill, l);
  return sum;
};

// current: { skillId: level } of the player's learned skills.
export const pointsSpent = (current, tree) => tree.reduce((sum, s) => sum + skillSpent(s, current[s.id] ?? 0), 0);

// Never negative: if a cost change ever leaves a player above their budget, they just cannot learn more for now.
export const freePoints = (level, current, tree) => Math.max(0, skillPointsTotal(level) - pointsSpent(current, tree));

export function checkLearn({ level, tier, skill, current, totalPoints, tree }) {
  const owned = current[skill.id] ?? 0;
  if (owned >= MAX_SKILL_LEVEL) return "SKILL_MAXED";
  if (level < skill.minLevel) return "SKILL_LOCKED_LEVEL";
  if (skill.evolvedOnly && tier < 2) return "SKILL_LOCKED_EVOLUTION";
  if (skill.monarchOnly && tier < 3) return "SKILL_LOCKED_MONARCH";
  if (skill.requiresSkillId && !(current[skill.requiresSkillId] > 0)) return "SKILL_LOCKED_PREREQ";
  if (pointsSpent(current, tree) + levelCost(skill, owned + 1) > totalPoints) return "NO_SKILL_POINTS";
  return null;
}
