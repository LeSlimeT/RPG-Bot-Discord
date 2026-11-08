// Hunt monsters and rank-exam guardians. Rewards are XP only until the economy exists (Phase 9).
export const MONSTERS = Object.freeze({
  SLIME: { id: "SLIME", name: "Slime des Ruines", level: 1, hp: 80, attack: 8, defense: 2, xp: 40 },
  GOBLIN: { id: "GOBLIN", name: "Gobelin Pillard", level: 3, hp: 200, attack: 14, defense: 4, xp: 90 },
  ASHWOLF: { id: "ASHWOLF", name: "Loup des Cendres", level: 6, hp: 420, attack: 24, defense: 7, xp: 200 },
  BONEGUARD: { id: "BONEGUARD", name: "Gardien Squelette", level: 10, hp: 800, attack: 38, defense: 12, xp: 480 },
  OGRE: { id: "OGRE", name: "Ogre des Ruines", level: 15, hp: 1100, attack: 56, defense: 18, xp: 1100 }
});

// Rank ladder for exams: passing the exam of rank X (at requiredLevel) promotes the player from the previous rank.
export const EXAMS = Object.freeze({
  D: { requiredLevel: 10, monster: { id: "EXAM_D", name: "Examinateur du Rang D", level: 10, hp: 600, attack: 40, defense: 12, xp: 600 } },
  C: { requiredLevel: 20, monster: { id: "EXAM_C", name: "Examinateur du Rang C", level: 20, hp: 1350, attack: 75, defense: 25, xp: 1500 } },
  B: { requiredLevel: 30, monster: { id: "EXAM_B", name: "Examinateur du Rang B", level: 30, hp: 2400, attack: 115, defense: 40, xp: 3000 } },
  A: { requiredLevel: 40, monster: { id: "EXAM_A", name: "Examinateur du Rang A", level: 40, hp: 3750, attack: 160, defense: 58, xp: 5500 } },
  S: { requiredLevel: 50, monster: { id: "EXAM_S", name: "Examinateur du Rang S", level: 50, hp: 5700, attack: 215, defense: 80, xp: 9000 } }
});
export const RANK_ORDER = Object.freeze(["E", "D", "C", "B", "A", "S", "SS", "SSS", "NATIONAL", "TRANSCENDENT"]);

// Monsters created by administrators (see services/content-service.js). Loaded into memory at startup and after every change.
const custom = new Map();
export function setCustomMonsters(rows) {
  custom.clear();
  for (const r of rows) custom.set(r.id, Object.freeze({ id: r.id, name: r.name, level: r.level, hp: r.hp, attack: r.attack, defense: r.defense, xp: r.xp, enabled: r.enabled }));
}
// A disabled monster cannot be started but a fight already running against it must still resolve (includeDisabled).
export function getHuntMonster(id, { includeDisabled = false } = {}) {
  if (Object.hasOwn(MONSTERS, id)) return MONSTERS[id];
  const m = custom.get(id);
  return m && (m.enabled || includeDisabled) ? m : null;
}
export const huntMonsters = () => [...Object.values(MONSTERS), ...[...custom.values()].filter((m) => m.enabled)];
