// Pure tower rules: an endless ladder of floors generated from the floor number. No Discord, no database.
// Every 5th floor is a Trial (turn limit), every 10th a Guardian (boss). Stats follow the rank-exam curve.

export const TRIAL_TURN_LIMIT = 10;
export const MAX_FLOOR = 9999;

const NORMAL_NAMES = ["Rôdeur de la Tour", "Sentinelle d'ombre", "Chasseur spectral", "Golem fissuré", "Bête des étages", "Veilleur égaré"];
const GUARDIANS = ["Gardien de Pierre", "Gardien des Flammes", "Gardien du Givre", "Gardien de la Foudre", "Gardien du Vide",
  "Gardien Écarlate", "Gardien des Lames", "Gardien Spectral", "Gardien Titanesque", "Gardien Monarque"];

export const floorKind = (n) => (n % 10 === 0 ? "GUARDIAN" : n % 5 === 0 ? "TRIAL" : "NORMAL");
export const floorLevel = (n) => Math.max(1, Math.round(n * 0.9));
export const towerId = (n) => `T${n}`;
// Button/monster ids come from the database but are still parsed strictly.
export function parseTowerId(id) {
  const m = /^T([1-9]\d{0,3})$/.exec(String(id));
  return m ? Number(m[1]) : null;
}

const MULT = { NORMAL: { hp: 0.8, atk: 0.9, def: 1, xp: 0.5 }, TRIAL: { hp: 0.9, atk: 0.95, def: 1, xp: 1 }, GUARDIAN: { hp: 1, atk: 1.05, def: 1, xp: 2 } };

export function towerMonster(n) {
  if (!Number.isInteger(n) || n < 1 || n > MAX_FLOOR) throw Object.assign(new Error("INVALID_FLOOR"), { code: "INVALID_FLOOR" });
  const kind = floorKind(n), lv = floorLevel(n), m = MULT[kind];
  const name = kind === "GUARDIAN" ? GUARDIANS[(n / 10 - 1) % GUARDIANS.length] : NORMAL_NAMES[n % NORMAL_NAMES.length];
  return {
    id: towerId(n), name, level: lv, kind, floor: n,
    hp: Math.max(80, Math.round(23.9 * lv ** 1.4 * m.hp)),
    attack: Math.max(8, Math.round(3.57 * lv ** 1.05 * m.atk)),
    defense: Math.max(2, Math.round(0.79 * lv ** 1.18 * m.def)),
    xp: Math.max(40, Math.round(12.5 * lv ** 1.68 * m.xp)),
    ...(kind === "TRIAL" ? { turnLimit: TRIAL_TURN_LIMIT } : {})
  };
}

// Shown next to the monster name: a trial is a mini-boss, a guardian is a guardian.
export const TOWER_TAG = { TRIAL: "MINI BOSS", GUARDIAN: "GARDIEN" };
export const KIND_LABEL = { NORMAL: "Étage", TRIAL: "Épreuve", GUARDIAN: "Gardien" };
