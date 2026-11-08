// Text forms of /panel that remain modals (the world boss; monsters, gear and dungeons use drop-down menus, see content-draft.js).
// Nothing here touches Discord or the database; the services still validate every value.
const fail = (code) => Object.assign(new Error(code), { code });

// "12 4 900" or "12, 4, 900" -> [12, 4, 900]; exactly n whole numbers or INVALID_FORMAT.
export function ints(text, n) {
  const parts = String(text ?? "").trim().split(/[\s,;]+/).filter(Boolean);
  if (parts.length !== n || !parts.every((p) => /^-?\d+$/.test(p))) throw fail("INVALID_FORMAT");
  return parts.map(Number);
}

export const FORMS = {
  event: {
    title: "Boss mondial",
    fields: [
      { id: "name", label: "Nom du boss", get: () => "" },
      { id: "hp", label: "PV", hint: "ex : 20000", get: () => "" },
      { id: "minutes", label: "Durée en minutes", hint: "ex : 5 (de 1 minute à 7 jours)", get: () => "" }
    ],
    parse(v) { const [hp] = ints(v.hp, 1), [minutes] = ints(v.minutes, 1); return { name: v.name, hp, minutes }; }
  }
};

// "0,25" and "0.25" both work.
export function number(text) {
  const n = Number(String(text ?? "").trim().replace(",", "."));
  if (!String(text ?? "").trim() || !Number.isFinite(n)) throw fail("INVALID_FORMAT");
  return n;
}
