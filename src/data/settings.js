// Game settings an administrator can change without redeploying (see /admin-reglages). Defaults are the values the game shipped with,
// so an empty table changes nothing. Loaded into memory at startup and after every change.
export const SETTINGS = Object.freeze({
  "loot.gold_rate": { label: "Or gagné par victoire (part de l'XP)", def: 0.4, min: 0, max: 5 },
  "loot.gear_normal": { label: "Chance de pièce d'équipement, victoire normale", def: 0.03, min: 0, max: 1 },
  "loot.gear_boss": { label: "Chance de pièce d'équipement, boss", def: 0.25, min: 0, max: 1 },
  "loot.crystal_boss": { label: "Chance de Cristal de renfort, boss", def: 0.3, min: 0, max: 1 },
  "shop.price_mult": { label: "Multiplicateur des prix de la boutique", def: 1, min: 0.1, max: 10 },
  "world.cooldown_min": { label: "Délai entre deux frappes du boss mondial (minutes)", def: 5, min: 1, max: 1440 },
  "mp.regen_pct": { label: "Régénération de MP par minute (part des MP max)", def: 0.02, min: 0, max: 1 },
  "hp.regen_pct": { label: "Régénération de PV par minute (part des PV max)", def: 0.02, min: 0, max: 1 }
});

const values = new Map();
export const setting = (key) => values.get(key) ?? SETTINGS[key].def;

const fail = (code) => Object.assign(new Error(code), { code });
export function cleanSetting(key, value) {
  const s = Object.hasOwn(SETTINGS, key) ? SETTINGS[key] : null;
  if (!s) throw fail("UNKNOWN_SETTING");
  if (typeof value !== "number" || !Number.isFinite(value) || value < s.min || value > s.max) throw fail("INVALID_VALUE");
  return value;
}

export function loadSettings(rows) {
  values.clear();
  for (const r of rows) { try { values.set(r.key, cleanSetting(r.key, r.value)); } catch { /* a stale or invalid row falls back to the default */ } }
}
