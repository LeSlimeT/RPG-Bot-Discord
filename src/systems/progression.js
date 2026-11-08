export const MAX_LEVEL = 100;
export const POINTS_PER_LEVEL = 3;
export const STATS = Object.freeze({
  strength: "Force",
  agility: "Agilité",
  intelligence: "Intelligence",
  vitality: "Vitalité",
  perception: "Perception"
});
// Per point spent: derived maximums grow with the stat (current value grows too).
export const STAT_BONUS = Object.freeze({
  vitality: { maxHp: 10 },
  intelligence: { maxMp: 5 }
});

export const xpToNextLevel = (level) => Math.round(100 * level ** 1.5);

export function applyXp({ level, experience }, amount) {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new RangeError("XP amount must be a positive integer.");
  }
  let newLevel = level;
  let xp = experience + amount;
  while (newLevel < MAX_LEVEL && xp >= xpToNextLevel(newLevel)) {
    xp -= xpToNextLevel(newLevel);
    newLevel++;
  }
  if (newLevel >= MAX_LEVEL) xp = 0; // no XP is stored past the cap
  const levelsGained = newLevel - level;
  return { level: newLevel, experience: xp, levelsGained, pointsGained: levelsGained * POINTS_PER_LEVEL };
}
