import { MONSTERS, getHuntMonster } from "./monsters.js";

// Solo dungeons. Rooms are drawn from `pool` (hunt monsters), then one rest room, then the boss.
// Rewards are XP only until the inventory exists (Phase 9): each room pays its monster's XP, the boss adds `clearXp`.
export const DUNGEON_MONSTERS = Object.freeze({
  SLIME_KING: { id: "SLIME_KING", name: "Roi Slime", level: 3, hp: 200, attack: 14, defense: 4, xp: 120 },
  GOBLIN_CHIEF: { id: "GOBLIN_CHIEF", name: "Chef Gobelin", level: 8, hp: 500, attack: 32, defense: 10, xp: 350 },
  ALPHA_WOLF: { id: "ALPHA_WOLF", name: "Alpha des Cendres", level: 14, hp: 900, attack: 50, defense: 18, xp: 800 },
  BONE_LORD: { id: "BONE_LORD", name: "Seigneur de la Crypte", level: 24, hp: 2050, attack: 92, defense: 32, xp: 2000 },
  OGRE_WARLORD: { id: "OGRE_WARLORD", name: "Seigneur de guerre Ogre", level: 35, hp: 3500, attack: 137, defense: 50, xp: 4500 }
});

export const DUNGEONS = Object.freeze({
  SLIME_CAVE: { id: "SLIME_CAVE", name: "Grotte des Slimes", rank: "E", requiredLevel: 2, rooms: 3, pool: ["SLIME", "GOBLIN"], boss: "SLIME_KING", clearXp: 150 },
  GOBLIN_DEN: { id: "GOBLIN_DEN", name: "Repaire gobelin", rank: "D", requiredLevel: 7, rooms: 3, pool: ["GOBLIN", "ASHWOLF"], boss: "GOBLIN_CHIEF", clearXp: 400 },
  ASH_FOREST: { id: "ASH_FOREST", name: "Forêt des Cendres", rank: "C", requiredLevel: 13, rooms: 4, pool: ["ASHWOLF", "BONEGUARD"], boss: "ALPHA_WOLF", clearXp: 1000 },
  LOST_CRYPT: { id: "LOST_CRYPT", name: "Crypte oubliée", rank: "B", requiredLevel: 23, rooms: 4, pool: ["BONEGUARD", "OGRE"], boss: "BONE_LORD", clearXp: 3000 },
  OGRE_CITADEL: { id: "OGRE_CITADEL", name: "Citadelle des Ogres", rank: "A", requiredLevel: 34, rooms: 5, pool: ["OGRE"], boss: "OGRE_WARLORD", clearXp: 7000 }
});

// Dungeons created by administrators. getDungeon resolves disabled ones only on request (runs and lobbies already started must finish).
const custom = new Map();
export function setCustomDungeons(rows) {
  custom.clear();
  for (const r of rows) custom.set(r.id, Object.freeze({ id: r.id, name: r.name, rank: r.rank, requiredLevel: r.requiredLevel, rooms: r.rooms, pool: Object.freeze([...r.pool]), boss: r.boss, clearXp: r.clearXp, enabled: r.enabled }));
}
export function getDungeon(id, { includeDisabled = false } = {}) {
  if (Object.hasOwn(DUNGEONS, id)) return DUNGEONS[id];
  const d = custom.get(id);
  return d && (d.enabled || includeDisabled) ? d : null;
}
export const allDungeons = () => [...Object.values(DUNGEONS), ...[...custom.values()].filter((d) => d.enabled)];

// Built-in hunt and dungeon monsters, then the ones created by administrators (a disabled one still resolves for rooms already generated).
export const getMonsterById = (id) =>
  Object.hasOwn(MONSTERS, id) ? MONSTERS[id] : Object.hasOwn(DUNGEON_MONSTERS, id) ? DUNGEON_MONSTERS[id] : getHuntMonster(id, { includeDisabled: true });
