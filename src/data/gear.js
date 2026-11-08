// Equipment catalogue: 3 slots x 5 tiers. Pieces add attribute points (shown as "Force 12 (+5)"):
// weapons add to the wearer's class attack attribute (Force, Agilité or Intelligence), armor adds Vitalité,
// accessories add Perception and Agilité. Rarity and upgrade level are per piece (stored on the owned piece).
const TIERS = [
  { tier: 1, requiredLevel: 1, attack: 3, vitality: 3, sense: 2, price: 150 },
  { tier: 2, requiredLevel: 10, attack: 7, vitality: 6, sense: 3, price: 600 },
  { tier: 3, requiredLevel: 20, attack: 13, vitality: 13, sense: 4, price: 1800 },
  { tier: 4, requiredLevel: 30, attack: 22, vitality: 20, sense: 5, price: 4500 },
  { tier: 5, requiredLevel: 40, attack: 32, vitality: 30, sense: 6, price: 10000 }
];
const PIECES = {
  WEAPON: [
    ["Épée rouillée", "Une lame ébréchée trouvée dans les ruines. Mieux que les poings."],
    ["Lame d'acier", "Forgée par un artisan de la guilde, solide et fiable."],
    ["Lame runique", "Gravée de runes qui vibrent au contact du mana."],
    ["Lame des abysses", "Forgée dans l'ombre des donjons profonds, elle boit la lumière."],
    ["Lame du monarque", "L'arme des monarques : on dit qu'elle choisit son porteur."]
  ],
  ARMOR: [
    ["Veste de cuir", "Cuir souple et usé, il protège des coups légers."],
    ["Cotte de mailles", "Un maillage serré qui arrête les lames ordinaires."],
    ["Armure runique", "Des plaques ornées de runes de protection."],
    ["Plastron des abysses", "Noirci par les profondeurs, presque indestructible."],
    ["Armure du monarque", "Portée par les monarques, elle ignore la peur."]
  ],
  ACCESSORY: [
    ["Anneau de bronze", "Un simple anneau qui aiguise les sens."],
    ["Anneau d'argent", "L'argent affine les réflexes de son porteur."],
    ["Anneau runique", "Les runes gravées guident le regard et le pas."],
    ["Anneau des abysses", "Trouvé au fond des abysses, il murmure les dangers."],
    ["Anneau du monarque", "L'anneau d'un monarque : rien ne lui échappe."]
  ]
};
export const SLOTS = Object.freeze(["WEAPON", "ARMOR", "ACCESSORY"]);
export const SLOT_LABEL = Object.freeze({ WEAPON: "Arme", ARMOR: "Armure", ACCESSORY: "Accessoire" });
const PRICE_FACTOR = { WEAPON: 1, ARMOR: 0.8, ACCESSORY: 0.9 };

export const GEAR = Object.freeze(Object.fromEntries(SLOTS.flatMap((slot) => TIERS.map((t) => {
  const id = `${slot}_${t.tier}`;
  const bonus = slot === "WEAPON" ? { attack: t.attack } : slot === "ARMOR" ? { vitality: t.vitality } : { perception: t.sense, agility: t.sense };
  const [name, description] = PIECES[slot][t.tier - 1];
  return [id, Object.freeze({ id, name, description, slot, tier: t.tier, requiredLevel: t.requiredLevel, price: Math.round(t.price * PRICE_FACTOR[slot]), bonus })];
}))));
// Pieces created by administrators. getGear resolves disabled ones too (owned pieces keep working); catalogue() lists only enabled ones.
const custom = new Map();
export function setCustomGear(rows) {
  custom.clear();
  for (const r of rows) custom.set(r.id, Object.freeze({ id: r.id, name: r.name, description: r.description, slot: r.slot, tier: r.tier, requiredLevel: r.requiredLevel, price: r.price, bonus: Object.freeze({ ...r.bonus }), enabled: r.enabled }));
}
export const getGear = (id) => (Object.hasOwn(GEAR, id) ? GEAR[id] : custom.get(id) ?? null);
export const catalogue = () => [...Object.values(GEAR), ...[...custom.values()].filter((g) => g.enabled)];
// Suggested level and price of a new piece (the admin dashboard and /panel prefill them from the tier).
export const tierDefaults = (slot, tier) => { const t = TIERS[tier - 1]; return t ? { requiredLevel: t.requiredLevel, price: Math.round(t.price * PRICE_FACTOR[slot]) } : null; };
export const TIER_COUNT = TIERS.length;
export const tierForLevel = (level) => TIERS.filter((t) => t.requiredLevel <= level).length || 1;
