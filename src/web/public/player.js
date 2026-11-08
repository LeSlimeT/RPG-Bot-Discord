// Read-only player dashboard. Server text is inserted with textContent only.
const $ = (id) => document.getElementById(id);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === "on") for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
async function api(path) {
  const res = await fetch(`/api/p/${path}`), data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.message ?? data.error ?? "Erreur"); e.status = res.status; throw e; } return data;
}
const table = (head, rows) => h("table", {}, h("tr", {}, head.map((c) => h("th", {}, c))), rows.map((r) => h("tr", {}, r.map((c) => h("td", {}, c)))));
const empty = (t) => h("p", { class: "mut" }, t);
const card = (...k) => h("div", { class: "card" }, ...k);

const views = {
  async profile() {
    const p = await api("me"), S = { strength: "Force", agility: "Agilité", intelligence: "Intelligence", vitality: "Vitalité", perception: "Perception" };
    return h("div", {}, h("h2", {}, p.name), card(
      h("p", {}, `${p.class} • rang ${p.rank} • niveau ${p.level} • ${p.xpNext ? `XP ${p.xp} / ${p.xpNext}` : "niveau max"}`),
      h("p", {}, `❤️ ${p.hp} / ${p.maxHp} • 💧 ${p.mp} / ${p.maxMp} • 💰 ${p.gold} or • points à répartir : ${p.points}`),
      h("p", {}, `🗼 Tour : étage ${p.tower} • ⚔️ Duels : ${p.wins} V / ${p.losses} D • Guilde : ${p.guild ?? "aucune"}`)),
      p.talent ? card(h("h3", {}, `🎲 Talent : ${p.talent.name}`), h("p", {}, p.talent.lore), h("p", {}, `Effets : ${p.talent.effects}`)) : null,
      card(h("h3", {}, "Attributs (équipement et talent inclus)"), table(["Attribut", "Total", "Base", "Équipement", "Talent"], Object.entries(S).map(([k, l]) => { const s = p.stats[k]; return [l, s.total, s.base, s.bonus ? `+${s.bonus}` : "—", s.talent ? `${s.talent > 0 ? "+" : "−"}${Math.abs(s.talent)} %` : "—"]; }))),
      h("p", { class: "mut" }, `Inscrit le ${new Date(p.since).toLocaleDateString("fr-FR")}. Pour agir (répartir les points, acheter, combattre) utilise le bot sur Discord : /menu → 👤 Profil.`));
  },
  async inventory() {
    const d = await api("inventory");
    return h("div", {}, h("h2", {}, "Inventaire"), card(`💰 ${d.gold} or`), d.items.length ? table(["Objet", "Quantité", "Effet"], d.items.map((i) => [i.name, `×${i.qty}`, i.text])) : empty("Aucun objet."));
  },
  async gear() {
    const g = await api("gear");
    return h("div", {}, h("h2", {}, "Équipement"), g.length ? table(["Pièce", "Emplacement", "Bonus", "Amélioration", "Vente"], g.map((x) =>
      [`${x.equipped ? "✅ " : ""}${x.label}`, `${x.slot} • niv. ${x.requiredLevel}+`, x.bonus, x.next ? `${x.next.cost} or (${x.next.chance} %)` : "niveau max", `${x.sell} or`])) : empty("Aucune pièce."),
      h("p", { class: "mut" }, "✅ = équipé."));
  },
  async quests() {
    const { quests, resetAt } = await api("quests"), L = { claimed: "✔ réclamée", done: "✅ à réclamer", open: "en cours" }, T = { DAILY: "Quotidiennes", MAIN: "Principale", SECONDARY: "Secondaires" };
    const box = h("div", {}, h("h2", {}, "Quêtes"), h("p", { class: "mut" }, `Les quotidiennes se réinitialisent le ${new Date(resetAt).toLocaleString("fr-FR")}. Réclame les récompenses avec /quests reclamer ou /menu.`));
    for (const [type, title] of Object.entries(T)) {
      const list = quests.filter((q) => q.type === type);
      if (list.length) box.append(h("h3", {}, title), table(["Quête", "État", "Récompense"], list.map((q) => [h("span", {}, h("strong", {}, q.title), h("div", { class: "mut" }, q.description)), q.state === "open" && q.progress != null ? `${q.progress}/${q.target}` : L[q.state], `+${q.xp} XP • +${q.gold} or`])));
    }
    return box;
  },
  async ranking() {
    const r = await api("ranking"), pos = (n) => (n ? `#${n}` : "—");
    const list = (title, rows, cols, cells) => h("div", {}, h("h3", {}, title), rows.length ? table(["#", ...cols], rows.map((x, i) => [i + 1, ...cells(x)])) : empty("Personne pour l'instant."));
    return h("div", {}, h("h2", {}, "Classements"), card(`Ta place — niveau : ${pos(r.me.level)} sur ${r.total} • Tour : ${pos(r.me.tower)} • Duels : ${pos(r.me.pvp)}`),
      list("Niveau (top 10)", r.level, ["Joueur", "Niveau", "Rang", "Classe"], (x) => [x.name, x.level, x.rank, x.class]),
      list("La Tour (top 10)", r.tower, ["Joueur", "Étage", "Niveau"], (x) => [x.name, x.tower, x.level]),
      list("Duels (top 10)", r.pvp, ["Joueur", "Victoires", "Défaites"], (x) => [x.name, x.wins, x.losses]));
  }
};
const LABELS = { profile: "👤 Profil", inventory: "🎒 Inventaire", gear: "⚔️ Équipement", quests: "📜 Quêtes", ranking: "🏆 Classements" };
async function go(key) {
  for (const b of $("tabs").children) b.classList.toggle("on", b.dataset.key === key);
  try { $("main").replaceChildren(await views[key]()); } catch (e) { $("main").replaceChildren(h("p", {}, `❌ ${e.message}`)); }
}
try {
  const me = await api("me");
  $("who").textContent = me.name; $("admin").hidden = !me.isAdmin; $("logout").hidden = false;
  $("logout").addEventListener("click", async () => { await fetch("/api/logout", { method: "POST", headers: { "content-type": "application/json", "x-requested-with": "dashboard" }, body: "{}" }); location.reload(); });
  $("tabs").replaceChildren(...Object.entries(LABELS).map(([key, label]) => h("button", { "data-key": key, on: { click: () => go(key) } }, label)));
  go("profile");
} catch (e) {
  $("main").replaceChildren(e.status === 404 ? h("p", {}, "Tu n'as pas encore de personnage : utilise /register sur Discord.")
    : h("p", {}, h("a", { href: "/login" }, "Se connecter avec Discord")));
}
