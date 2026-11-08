export const MAX_SKILL_LEVEL = 5;
export const EVOLUTION_LEVEL = 30;
export const MONARCH_LEVEL = 60; // second evolution: the Monarch tier

// Slot layout shared by every class tree: strict chain 1 -> 2 -> 3 -> 4 -> 5.
// `requires` is a 0-based slot index; `pointCost` is paid for every level of the skill.
const SLOTS = [
  { type: "active", minLevel: 1, requires: null, pointCost: 1 },
  { type: "passive", minLevel: 5, requires: 0, pointCost: 2 },
  { type: "active", minLevel: 10, requires: 1, pointCost: 3 },
  { type: "ultimate", minLevel: 20, requires: 2, pointCost: 5 },
  { type: "active", minLevel: EVOLUTION_LEVEL, requires: 3, pointCost: 4, evolvedOnly: true },
  { type: "monarch", minLevel: MONARCH_LEVEL, requires: 4, pointCost: 6, monarchOnly: true }
];

// Skill rows: [name, description, manaCost, cooldownTurns, effect]
// Active effect: { m: damage multiplier, st: "bleed"|"weaken"|"stun", t: turns, guard, evade, heal, drain, self }
// Passive effect: { passive: "defUp"|"critUp"|"dmgUp"|"enemyWeak" } (value scales with skill level)
export const CLASS_DEFS = Object.freeze({
  WARRIOR: { name: "Guerrier", evolvesTo: "BERSERKER", skills: [
    ["Frappe Lourde", "Un coup puissant qui brise la garde de l'ennemi.", 8, 1, { m: 1.5 }],
    ["Peau d'Acier", "Réduit durablement les dégâts subis.", 0, 0, { passive: "defUp" }],
    ["Cri de Guerre", "Frappe l'ennemi et l'affaiblit pendant 2 tours.", 15, 3, { m: 0.8, st: "weaken", t: 2 }],
    ["Fureur du Titan", "Déchaîne une série de coups dévastateurs.", 40, 6, { m: 3.5 }],
    ["Lame Écarlate", "Sacrifie 10 % de ta vie pour une frappe qui fait saigner l'ennemi.", 25, 4, { m: 3, st: "bleed", t: 3, self: 0.1 }]] },
  ASSASSIN: { name: "Assassin", evolvesTo: "DUSKBLADE", skills: [
    ["Entaille Fantôme", "Une attaque rapide visant les points faibles.", 8, 1, { m: 1.5 }],
    ["Instinct du Prédateur", "Augmente les chances de coup critique.", 0, 0, { passive: "critUp" }],
    ["Pas Voilé", "Frappe puis esquive la prochaine attaque ennemie.", 15, 3, { m: 0.7, evade: true }],
    ["Danse des Lames Mortes", "Une rafale de coups mortels enchaînés.", 40, 6, { m: 3.5 }],
    ["Exécution Silencieuse", "Une frappe qui fait saigner l'ennemi.", 25, 4, { m: 2.5, st: "bleed", t: 3 }]] },
  MAGE: { name: "Mage", evolvesTo: "ARCHMAGE", skills: [
    ["Éclat Arcanique", "Un projectile de pure énergie magique.", 10, 1, { m: 1.5 }],
    ["Esprit Limpide", "Un esprit concentré : tes sorts infligent plus de dégâts.", 0, 0, { passive: "dmgUp" }],
    ["Lance de Givre", "Transperce l'ennemi et l'affaiblit pendant 2 tours.", 18, 3, { m: 1.3, st: "weaken", t: 2 }],
    ["Cataclysme Astral", "Fait s'abattre une pluie d'astres sur le champ de bataille.", 45, 7, { m: 3.8 }],
    ["Nova Runique", "Une explosion de runes qui étourdit l'ennemi 1 tour.", 30, 5, { m: 2.4, st: "stun", t: 1 }]] },
  ARCHER: { name: "Archer", evolvesTo: "SNIPER", skills: [
    ["Tir Précis", "Une flèche tirée avec un soin extrême.", 6, 1, { m: 1.4 }],
    ["Œil de Faucon", "Améliore la précision : plus de coups critiques.", 0, 0, { passive: "critUp" }],
    ["Pluie de Flèches", "Arrose l'ennemi d'une volée de traits.", 16, 3, { m: 1.8 }],
    ["Trait du Zénith", "Une flèche unique qui perce toute défense.", 40, 6, { m: 3.6 }],
    ["Tir Spectral", "Un trait rapide et mortel.", 25, 4, { m: 2.6 }]] },
  SUMMONER: { name: "Invocateur", evolvesTo: "SPIRITMASTER", skills: [
    ["Appel du Familier", "Ton familier invoqué frappe l'ennemi.", 12, 2, { m: 1.4 }],
    ["Lien Spirituel", "Tes esprits te protègent : tu subis moins de dégâts.", 0, 0, { passive: "defUp" }],
    ["Gardien Éthéré", "Invoque un protecteur : dégâts de ce tour divisés par 2 et 10 % de vie rendus.", 20, 4, { guard: true, heal: 0.1 }],
    ["Procession Céleste", "Convoque une armée d'esprits.", 45, 7, { m: 3.6 }],
    ["Pacte Majeur", "Fusionne brièvement avec un esprit : dégâts et soin.", 30, 5, { m: 2.6, heal: 0.15 }]] },
  NECROMANCER: { name: "Nécromancien", evolvesTo: "GRAVEMASTER", skills: [
    ["Toucher Funeste", "Draine la vie d'un ennemi.", 8, 1, { m: 1.3, drain: 0.15 }],
    ["Aura Macabre", "Affaiblit en permanence les dégâts des ennemis.", 0, 0, { passive: "enemyWeak" }],
    ["Lever les Morts", "Fait surgir un serviteur d'outre-tombe qui frappe l'ennemi.", 20, 3, { m: 1.6 }],
    ["Marée des Âmes", "Libère un flot d'âmes qui ravage l'ennemi et te soigne.", 45, 7, { m: 3.8, drain: 0.1 }],
    ["Étreinte du Tombeau", "Emprisonne l'ennemi dans une prison d'os : il perd 2 tours.", 30, 5, { m: 1.5, st: "stun", t: 2 }]] }
});

// Sixth skill of every tree: the Monarch power, usable only by the third tier. Costs 50 MP so a base MP pool can pay for it.
const MONARCH_POWERS = {
  WARRIOR: ["Domaine du Titan", "Un impact colossal qui affaiblit l'ennemi pendant 3 tours.", 50, 8, { m: 4.5, st: "weaken", t: 3 }],
  ASSASSIN: ["Royaume des Ombres", "Une frappe tirée des ombres, puis tu disparais : la prochaine attaque ennemie est esquivée.", 50, 8, { m: 4, evade: true }],
  MAGE: ["Sceau du Monarque", "Un sceau arcanique qui ravage l'ennemi et l'étourdit 1 tour.", 50, 8, { m: 4.5, st: "stun", t: 1 }],
  ARCHER: ["Tempête du Zénith", "Un déluge de flèches qui fait saigner l'ennemi pendant 4 tours.", 50, 8, { m: 4.2, st: "bleed", t: 4 }],
  SUMMONER: ["Légion Éternelle", "Une légion d'esprits frappe l'ennemi et te rend 25 % de vie.", 50, 8, { m: 3.8, heal: 0.25 }],
  NECROMANCER: ["Souveraineté des Morts", "Draine 25 % des dégâts infligés en vie.", 50, 8, { m: 4, drain: 0.25 }]
};

export const MONARCHS = Object.freeze({
  TITAN_MONARCH: { name: "Monarque des Titans", base: "WARRIOR" },
  SHADOW_MONARCH: { name: "Monarque des Ombres", base: "ASSASSIN" },
  ARCANE_MONARCH: { name: "Monarque des Arcanes", base: "MAGE" },
  WIND_MONARCH: { name: "Monarque des Vents", base: "ARCHER" },
  SPIRIT_MONARCH: { name: "Monarque des Esprits", base: "SUMMONER" },
  DEATH_MONARCH: { name: "Monarque des Morts", base: "NECROMANCER" }
});
const monarchOf = (base) => Object.keys(MONARCHS).find((id) => MONARCHS[id].base === base);

export const ADVANCED_CLASSES = Object.freeze({
  BERSERKER: { name: "Berserker", base: "WARRIOR" },
  DUSKBLADE: { name: "Lame Crépusculaire", base: "ASSASSIN" },
  ARCHMAGE: { name: "Archimage", base: "MAGE" },
  SNIPER: { name: "Tireur d'élite", base: "ARCHER" },
  SPIRITMASTER: { name: "Maître des Esprits", base: "SUMMONER" },
  GRAVEMASTER: { name: "Maître des Tombes", base: "NECROMANCER" }
});

export function getClass(id) {
  if (Object.hasOwn(CLASS_DEFS, id)) {
    return { id, name: CLASS_DEFS[id].name, tier: 1, baseId: id, evolvesTo: CLASS_DEFS[id].evolvesTo };
  }
  if (Object.hasOwn(ADVANCED_CLASSES, id)) {
    return { id, name: ADVANCED_CLASSES[id].name, tier: 2, baseId: ADVANCED_CLASSES[id].base, evolvesTo: monarchOf(ADVANCED_CLASSES[id].base) };
  }
  if (Object.hasOwn(MONARCHS, id)) return { id, name: MONARCHS[id].name, tier: 3, baseId: MONARCHS[id].base, evolvesTo: null };
  return null;
}

export const getClassName = (id) => getClass(id)?.name ?? "Non éveillée";

export function getSkillTree(classId) {
  const cls = getClass(classId);
  if (!cls) return [];
  const rows = [...CLASS_DEFS[cls.baseId].skills, MONARCH_POWERS[cls.baseId]];
  return rows.map(([name, description, manaCost, cooldown, effect], i) => ({
    id: `${cls.baseId}_${i + 1}`,
    slot: i + 1,
    name, description, manaCost, cooldown, effect,
    type: SLOTS[i].type,
    minLevel: SLOTS[i].minLevel,
    pointCost: SLOTS[i].pointCost,
    requiresSkillId: SLOTS[i].requires === null ? null : `${cls.baseId}_${SLOTS[i].requires + 1}`,
    evolvedOnly: Boolean(SLOTS[i].evolvedOnly),
    monarchOnly: Boolean(SLOTS[i].monarchOnly)
  }));
}
