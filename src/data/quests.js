// Quest definitions. One objective per quest; rewards: XP, gold (30% of the XP) and one potion (derived below).
// Objective kinds:
//   event-based (counted as they happen): KILL { target, monsterId?, minMonsterLevel? } (hunts and dungeon rooms), LEARN_SKILL { target }, DUNGEON_CLEAR { target }
//   state-based (read from the character):  LEVEL { level }, RANK { rank }, AWAKENED, EVOLVED
// Types: DAILY (resets 00:00 UTC), SECONDARY (once), MAIN (once, strict chain in this order),
//        hidden: true quests are not listed until the player has made progress on them.
export const QUESTS = Object.freeze([
  { id: "DAILY_HUNT_3", type: "DAILY", title: "Chasse du jour", description: "Remporte 3 combats (`/hunt` ou donjon).", objective: { kind: "KILL", target: 3 }, xp: 120 },
  { id: "DAILY_HUNT_6", type: "DAILY", title: "Chasseur acharné", description: "Remporte 6 combats (`/hunt` ou donjon).", objective: { kind: "KILL", target: 6 }, xp: 300 },
  { id: "DAILY_PREY", type: "DAILY", title: "Proie de choix", description: "Remporte 1 combat contre un monstre de niveau 3 ou plus.", objective: { kind: "KILL", target: 1, minMonsterLevel: 3 }, xp: 150 },

  { id: "SEC_FIRST_BLOOD", type: "SECONDARY", title: "Premier sang", description: "Remporte ton premier combat.", objective: { kind: "KILL", target: 1 }, xp: 60 },
  { id: "SEC_APPRENTICE", type: "SECONDARY", title: "Apprenti", description: "Apprends ou améliore une compétence avec `/skills apprendre`.", objective: { kind: "LEARN_SKILL", target: 1 }, xp: 80 },
  { id: "SEC_DUNGEON", type: "SECONDARY", title: "Explorateur", description: "Termine un donjon avec `/dungeon entrer`.", objective: { kind: "DUNGEON_CLEAR", target: 1 }, xp: 300, minLevel: 2 },
  { id: "SEC_GOBLINS", type: "SECONDARY", title: "Fléau des gobelins", description: "Vaincs 3 Gobelins Pillards.", objective: { kind: "KILL", target: 3, monsterId: "GOBLIN" }, xp: 200, minLevel: 3 },
  { id: "SEC_WOLVES", type: "SECONDARY", title: "Meute de cendres", description: "Vaincs 2 Loups des Cendres.", objective: { kind: "KILL", target: 2, monsterId: "ASHWOLF" }, xp: 400, minLevel: 6 },
  { id: "SEC_SKELETONS", type: "SECONDARY", title: "Repos interrompu", description: "Vaincs 2 Gardiens Squelettes.", objective: { kind: "KILL", target: 2, monsterId: "BONEGUARD" }, xp: 900, minLevel: 10 },

  { id: "MAIN_1", type: "MAIN", title: "L'Éveil", description: "Laisse le SYSTEM révéler ta classe avec `/awaken`.", objective: { kind: "AWAKENED" }, xp: 100 },
  { id: "MAIN_2", type: "MAIN", title: "Première ascension", description: "Atteins le niveau 5.", objective: { kind: "LEVEL", level: 5 }, xp: 300 },
  { id: "MAIN_3", type: "MAIN", title: "Épreuve du Rang D", description: "Réussis l'examen du rang D avec `/exam`.", objective: { kind: "RANK", rank: "D" }, xp: 800 },
  { id: "MAIN_4", type: "MAIN", title: "Épreuve du Rang C", description: "Réussis l'examen du rang C avec `/exam`.", objective: { kind: "RANK", rank: "C" }, xp: 2500 },
  { id: "MAIN_5", type: "MAIN", title: "Transcendance", description: "Fais évoluer ta classe avec `/evolve`.", objective: { kind: "EVOLVED" }, xp: 4000 },
  { id: "MAIN_6", type: "MAIN", title: "Épreuve du Rang B", description: "Réussis l'examen du rang B avec `/exam`.", objective: { kind: "RANK", rank: "B" }, xp: 6000 },
  { id: "MAIN_7", type: "MAIN", title: "Épreuve du Rang A", description: "Réussis l'examen du rang A avec `/exam`.", objective: { kind: "RANK", rank: "A" }, xp: 9000 },
  { id: "MAIN_8", type: "MAIN", title: "Épreuve du Rang S", description: "Réussis l'examen du rang S avec `/exam`.", objective: { kind: "RANK", rank: "S" }, xp: 15000 },

  { id: "HID_SLIMES", type: "SECONDARY", hidden: true, title: "Marée visqueuse", description: "Un nid de Slimes prolifère. Vaincs 10 Slimes des Ruines.", objective: { kind: "KILL", target: 10, monsterId: "SLIME" }, xp: 250 },
  { id: "HID_OGRE", type: "SECONDARY", hidden: true, title: "Briseur d'ogre", description: "Tu as terrassé un Ogre des Ruines.", objective: { kind: "KILL", target: 1, monsterId: "OGRE" }, xp: 1500 }
].map((q) => ({ ...q, gold: Math.round(q.xp * 0.3), items: [{ id: q.type === "MAIN" ? "HP_M" : "HP_S", qty: 1 }] })));
