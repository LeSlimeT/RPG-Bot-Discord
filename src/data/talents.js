// Talents drawn at awakening with two six-sided dice (total 2..12). Each one changes attributes by a percentage; a negative value is a malus.
// 7 is the most common total, 2 and 12 the rarest: the cursed and the legendary talent.
export const ATTRIBUTES = ["strength", "agility", "intelligence", "vitality", "perception"];
const ALL = Object.fromEntries(ATTRIBUTES.map((k) => [k, 0.1]));

export const TALENTS = Object.freeze({
  VOID_CURSE: { name: "Malédiction du Néant", sum: 2, mods: Object.fromEntries(ATTRIBUTES.map((k) => [k, -0.1])), lore: "Le SYSTEM t'a marqué d'une malédiction : tout est un peu plus dur pour toi." },
  FRAIL_BODY: { name: "Corps fragile", sum: 3, mods: { vitality: -0.2, intelligence: 0.15 }, lore: "Un corps frêle mais un esprit affûté." },
  HOT_BLOOD: { name: "Sang bouillant", sum: 4, mods: { strength: 0.15, vitality: -0.1 }, lore: "Tu frappes fort mais tu encaisses mal." },
  SCATTERED_MIND: { name: "Esprit dispersé", sum: 5, mods: { intelligence: 0.15, perception: -0.1 }, lore: "Brillant, mais toujours distrait." },
  QUICK_REFLEXES: { name: "Réflexes vifs", sum: 6, mods: { agility: 0.12, strength: -0.05 }, lore: "Rapide comme l'éclair, un peu moins robuste." },
  BALANCED: { name: "Équilibré", sum: 7, mods: Object.fromEntries(ATTRIBUTES.map((k) => [k, 0.03])), lore: "Rien d'extraordinaire, rien de négatif : un petit bonus partout." },
  ENDURING: { name: "Endurant", sum: 8, mods: { vitality: 0.15, agility: -0.05 }, lore: "Tu tiens le coup, au prix d'un peu de souplesse." },
  SHARP_EYE: { name: "Œil acéré", sum: 9, mods: { perception: 0.2, vitality: -0.05 }, lore: "Rien ne t'échappe : les coups critiques te sourient." },
  PRODIGY: { name: "Esprit prodige", sum: 10, mods: { intelligence: 0.2, perception: 0.1 }, lore: "Un génie né, sans contrepartie." },
  TITAN_STRENGTH: { name: "Force du Titan", sum: 11, mods: { strength: 0.2, vitality: 0.1 }, lore: "Une puissance brute et une peau épaisse." },
  CHOSEN: { name: "Élu du SYSTEM", sum: 12, mods: ALL, lore: "Le SYSTEM lui-même te favorise : tous tes attributs montent de 10 %." }
});

const BY_SUM = Object.fromEntries(Object.entries(TALENTS).map(([id, t]) => [t.sum, id]));
export const talentForSum = (sum) => BY_SUM[sum] ?? null;
export const getTalent = (id) => (Object.hasOwn(TALENTS, id ?? "") ? { id, ...TALENTS[id] } : null);

// Multiplier on one attribute (1 = no talent or no effect on that attribute).
export const talentFactor = (talentId, attribute) => 1 + (getTalent(talentId)?.mods[attribute] ?? 0);

const NAMES = { strength: "Force", agility: "Agilité", intelligence: "Intelligence", vitality: "Vitalité", perception: "Perception" };
const pct = (v) => `${v > 0 ? "+" : "−"}${Math.round(Math.abs(v) * 100)} %`;
// "Force +15 % • Vitalité −10 %": every effect, bonus and malus, in plain words.
export const describeTalent = (t) => Object.entries(t.mods).map(([k, v]) => `${NAMES[k]} ${pct(v)}`).join(" • ");
