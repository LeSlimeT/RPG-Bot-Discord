// Admin dashboard. Everything from the server (player names, content names) is inserted with textContent, never as HTML.
const $ = (id) => document.getElementById(id);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === "on") for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
let toastTimer;
function toast(msg, ok = false) { const t = $("toast"); t.textContent = msg; t.className = ok ? "ok" : "bad"; t.style.display = "block"; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.style.display = "none"), 4000); }

async function api(method, path, body) {
  const res = await fetch(`/api/${path}`, { method, headers: method === "GET" ? {} : { "content-type": "application/json", "x-requested-with": "dashboard" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.message ?? data.error ?? "Erreur"); e.status = res.status; throw e; }
  return data;
}
// Runs an action, reports success or the server's French error message, and returns undefined on failure.
async function run(fn, okMsg) { try { const r = await fn(); if (okMsg) toast(okMsg, true); return r ?? true; } catch (e) { toast(`❌ ${e.message}`); } }

let meta, me;
const opts = (list, sel) => list.map((o) => { const [v, l] = typeof o === "string" ? [o, o] : [o.id, o.name]; return h("option", { value: v, selected: v === sel }, l); });
const field = (label, input) => h("label", {}, label, input);
const num = (v = "") => h("input", { type: "number", value: v, step: "any", style: "width:110px" });
const txt = (v = "") => h("input", { type: "text", value: v });

// ---- content (monsters, gear, dungeons): every number is picked from a drop-down menu ----
const KINDS = {
  monster: { title: "Monstres", cols: ["name", "level", "hp", "attack", "defense", "xp"] },
  gear: { title: "Équipements", cols: ["name", "slot", "tier", "requiredLevel", "price", "bonus"] },
  dungeon: { title: "Donjons", cols: ["name", "rank", "requiredLevel", "rooms", "boss", "clearXp"] }
};
const nameOfMonster = (id) => meta.monsters.find((m) => m.id === id)?.name ?? id;
const show = (kind, row, col) => { const v = row[col]; return col === "bonus" ? Object.entries(v).map(([k, n]) => `${meta.statLabels[k]} +${n}`).join(", ") : col === "boss" ? nameOfMonster(v) : v; };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const sel = (values, cur, label = (v) => v) => h("select", {}, values.map((v) => h("option", { value: v, selected: String(v) === String(cur) }, label(v))));
const monsterOpts = (cur, optional) => h("select", {}, optional ? h("option", { value: "" }, "—") : null, meta.monsters.map((m) => h("option", { value: m.id, selected: m.id === cur }, `${m.name} (niv. ${m.level})`)));

function contentForm(kind, row, done) {
  const v = (k, d = "") => row?.[k] ?? d, E = {}, line = h("div", { class: "row" });
  const add = (key, label, el) => { E[key] = el; line.append(field(label, el)); return el; };
  add("name", "Nom", txt(v("name")));
  let getBody;
  if (kind === "monster") {
    add("level", "Niveau", sel(range(1, 200), v("level", 10)));
    for (const [k, l] of [["hp", "PV"], ["attack", "Attaque"], ["defense", "Défense"], ["xp", "XP donnée"]]) add(k, l, num(v(k)));
    // choosing a level fills the four numbers; they stay editable one by one
    const fill = async () => { const d = await run(() => api("GET", `defaults/monster?level=${E.level.value}`)); if (d && d !== true) for (const k of ["hp", "attack", "defense", "xp"]) E[k].value = d[k]; };
    E.level.addEventListener("change", fill);
    if (!row) fill();
    getBody = () => ({ name: E.name.value, level: +E.level.value, hp: +E.hp.value, attack: +E.attack.value, defense: +E.defense.value, xp: +E.xp.value });
  } else if (kind === "gear") {
    add("description", "Description", txt(v("description")));
    add("slot", "Emplacement", sel(meta.slots, v("slot", "WEAPON"), (s) => meta.slotLabels[s]));
    add("tier", "Palier", sel(range(1, 5), v("tier", 1), (t) => `Palier ${t}`));
    add("requiredLevel", "Niveau requis", sel(range(1, 100), v("requiredLevel", 1)));
    add("price", "Prix", num(v("price", 150)));
    // the tier suggests a level and a price, the slot only the price (both stay editable)
    const fill = (withLevel) => async () => { const d = await run(() => api("GET", `defaults/gear?slot=${E.slot.value}&tier=${E.tier.value}`)); if (d && d !== true) { E.price.value = d.price; if (withLevel) E.requiredLevel.value = d.requiredLevel; } };
    E.tier.addEventListener("change", fill(true)); E.slot.addEventListener("change", fill(false));
    if (!row) fill(true)();
    // bonuses: pick the statistic from a menu, then its points
    const bonus = { ...(row?.bonus ?? {}) }, list = h("div", { class: "mut" }), stat = sel(Object.keys(meta.statLabels), "attack", (k) => meta.statLabels[k]), pts = num(5);
    const draw = () => list.replaceChildren(Object.keys(bonus).length ? Object.entries(bonus).map(([k, n]) => h("span", {}, `${meta.statLabels[k]} +${n} `, h("button", { on: { click: () => { delete bonus[k]; draw(); } } }, "✕"), " ")) : "Aucun bonus : choisis une statistique et ses points.");
    draw();
    line.append(h("div", { style: "flex-basis:100%" }, h("div", { class: "row" }, field("Statistique", stat), field("Points (1 à 500)", pts),
      h("button", { on: { click: () => { const n = Number(pts.value); if (Number.isInteger(n) && n >= 1 && n <= 500) { bonus[stat.value] = n; draw(); } else toast("❌ Points : un nombre entier de 1 à 500."); } } }, "Ajouter / modifier")), list));
    getBody = () => ({ name: E.name.value, description: E.description.value, slot: E.slot.value, tier: +E.tier.value, requiredLevel: +E.requiredLevel.value, price: +E.price.value, bonus: { attack: 0, vitality: 0, perception: 0, agility: 0, ...bonus } });
  } else {
    add("rank", "Rang", sel(meta.dungeonRanks, v("rank", "E"), (r) => `Rang ${r}`));
    add("requiredLevel", "Niveau requis", sel(range(1, 100), v("requiredLevel", 1)));
    add("rooms", "Salles", sel(range(1, 8), v("rooms", 3), (n) => `${n} salle${n > 1 ? "s" : ""}`));
    add("clearXp", "XP de clôture", sel(meta.clearXp, v("clearXp", 150), (x) => `+${x} XP`));
    [0, 1, 2].forEach((i) => add(`pool${i}`, `Monstre de salle ${i + 1}${i ? " (option)" : ""}`, monsterOpts(row?.pool?.[i], i > 0)));
    add("boss", "Boss final", monsterOpts(row?.boss));
    getBody = () => ({ name: E.name.value, rank: E.rank.value, requiredLevel: +E.requiredLevel.value, rooms: +E.rooms.value, clearXp: +E.clearXp.value, pool: [E.pool0, E.pool1, E.pool2].map((e) => e.value).filter(Boolean), boss: E.boss.value });
  }
  return h("div", { class: "card" }, h("h3", {}, row ? "Modifier" : "Créer"), line,
    h("button", { class: "primary", on: { click: async () => { if (await run(() => (row ? api("PUT", `${kind}/${row.id}`, getBody()) : api("POST", kind, getBody())), "✅ Enregistré.")) done(); } } }, "Enregistrer"), " ", h("button", { on: { click: done } }, "Annuler"));
}

async function viewContent(kind) {
  const k = KINDS[kind], rows = await api("GET", kind), box = h("div");
  const reload = () => go(kind);
  box.append(h("h2", {}, k.title), h("p", { class: "mut" }, "Contenu créé par les administrateurs (le contenu de base du jeu n'est pas modifiable ici)."));
  const slot = h("div");
  box.append(h("button", { class: "primary", on: { click: () => slot.replaceChildren(contentForm(kind, null, reload)) } }, "+ Nouveau"), slot,
    h("table", {}, h("tr", {}, k.cols.map((c) => h("th", {}, c)), h("th")),
      rows.map((r) => h("tr", { class: r.enabled ? "" : "off" }, k.cols.map((c) => h("td", {}, show(kind, r, c))),
        h("td", {}, h("button", { on: { click: () => slot.replaceChildren(contentForm(kind, r, reload)) } }, "Modifier"), " ",
          h("button", { on: { click: async () => { if (await run(() => api("PUT", `${kind}/${r.id}`, { enabled: !r.enabled }), r.enabled ? "🚫 Désactivé." : "✅ Activé.")) reload(); } } }, r.enabled ? "Désactiver" : "Activer"), " ",
          h("button", { class: "danger", on: { click: async () => { if (confirm(`Supprimer « ${r.name} » ?`) && await run(() => api("DELETE", `${kind}/${r.id}`), "✅ Supprimé.")) reload(); } } }, "Supprimer"))))),
    rows.length ? null : h("p", { class: "mut" }, "Rien de créé pour l'instant."));
  return box;
}

// ---- players ----
async function viewPlayers() {
  const box = h("div", {}, h("h2", {}, "Joueurs")), q = txt(), list = h("div"), detail = h("div");
  const search = async () => {
    const rows = await run(() => api("GET", `players?q=${encodeURIComponent(q.value)}`)); if (!rows || rows === true) return;
    list.replaceChildren(h("table", {}, rows.map((p) => h("tr", {}, h("td", {}, p.characterName), h("td", {}, `niv. ${p.level} • rang ${p.rank}`), h("td", { class: "mut" }, p.discordTag ?? p.discordUserId),
      h("td", {}, h("button", { on: { click: () => open(p.discordUserId) } }, "Ouvrir")))), rows.length ? null : h("p", { class: "mut" }, "Aucun joueur trouvé.")));
  };
  async function open(id) {
    const p = await run(() => api("GET", `players/${id}`)); if (!p || p === true) return;
    const act = (name, body, msg) => async () => { if (await run(() => api("POST", `players/${id}/${name}`, body()), msg)) open(id); };
    const lvl = num(p.level + 1), gold = num(), qty = num(1), rank = h("select", {}, opts(meta.ranks, p.rank)), cls = h("select", {}, opts(meta.classes, p.className)),
      item = h("select", {}, opts(meta.items)), gear = h("select", {}, opts(meta.gear)), rar = h("select", {}, opts(meta.rarities));
    detail.replaceChildren(h("div", { class: "card" }, h("h3", {}, `${p.characterName} (${p.discordTag ?? p.discordUserId})`),
      h("p", {}, `Niveau ${p.level} • rang ${p.rank} • classe ${p.className ?? "non éveillée"} • PV ${p.currentHp}/${p.maxHp} • PM ${p.currentMp}/${p.maxMp} • or ${p.gold} • points libres ${p.unspentPoints}`),
      h("p", { class: "mut" }, `FOR ${p.strength} AGI ${p.agility} INT ${p.intelligence} VIT ${p.vitality} PER ${p.perception} • Tour : étage ${p.towerFloor} • PvP ${p.pvpWins} V / ${p.pvpLosses} D • ${p.skills.length} compétence(s), ${p.gear.length} pièce(s)`),
      h("div", { class: "row" }, field("Nouveau niveau (supérieur à l'actuel)", lvl), h("button", { on: { click: act("level", () => ({ level: Number(lvl.value) }), "✅ Niveau modifié.") } }, "Appliquer")),
      h("div", { class: "row" }, field("Or (négatif pour retirer)", gold), h("button", { on: { click: act("gold", () => ({ amount: Number(gold.value) }), "✅ Or modifié.") } }, "Appliquer")),
      h("div", { class: "row" }, field("Rang", rank), h("button", { on: { click: act("rank", () => ({ rank: rank.value }), "✅ Rang modifié.") } }, "Appliquer")),
      h("div", { class: "row" }, field("Classe (changer de famille réinitialise les compétences)", cls), h("button", { on: { click: act("class", () => ({ class: cls.value }), "✅ Classe modifiée.") } }, "Appliquer")),
      h("div", { class: "row" }, field("Objet", item), field("Quantité", qty), h("button", { on: { click: act("item", () => ({ item: item.value, qty: Number(qty.value) }), "✅ Objet donné.") } }, "Donner")),
      h("div", { class: "row" }, field("Pièce d'équipement", gear), field("Rareté", rar), h("button", { on: { click: act("gear", () => ({ gear: gear.value, rarity: rar.value }), "✅ Pièce donnée.") } }, "Donner")),
      me.level === "PRINCIPAL_ADMIN" ? h("div", { class: "row" }, h("button", { class: "danger", on: { click: () => { if (prompt(`Reset complet (l'ancien état est archivé dans le journal). Tape le nom du personnage pour confirmer : ${p.characterName}`) === p.characterName) act("reset", () => ({ confirm: true }), "✅ Joueur remis à zéro.")(); } } }, "Reset complet")) : h("p", { class: "mut" }, "Le reset est réservé à l'Administrateur principal.")));
  }
  box.append(h("div", { class: "row" }, field("Nom du personnage ou identifiant Discord", q), h("button", { class: "primary", on: { click: search } }, "Rechercher")), list, detail);
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") search(); });
  await search();
  return box;
}

// ---- settings, world boss, audit ----
async function viewSettings() {
  const rows = await api("GET", "settings");
  return h("div", {}, h("h2", {}, "Réglages"), h("table", {}, rows.map((s) => { const v = num(s.value); v.min = s.min; v.max = s.max;
    return h("tr", {}, h("td", {}, s.label, h("div", { class: "mut" }, `défaut ${s.def} • de ${s.min} à ${s.max}`)), h("td", {}, v),
      h("td", {}, h("button", { class: "primary", on: { click: async () => { if (await run(() => api("PUT", `settings/${s.key}`, { value: Number(v.value) }), "✅ Enregistré.")) go("settings"); } } }, "Enregistrer"), " ",
        s.custom ? h("button", { on: { click: async () => { if (await run(() => api("DELETE", `settings/${s.key}`), "✅ Valeur par défaut rétablie.")) go("settings"); } } }, "Défaut") : h("span", { class: "mut" }, "défaut")));
  })));
}

async function viewEvent() {
  const e = await api("GET", "event"), box = h("div", {}, h("h2", {}, "Boss mondial"));
  if (e) box.append(h("div", { class: "card" }, h("p", {}, `En cours : ${e.name} — ${e.hp} / ${e.maxHp} PV • fin ${new Date(e.endsAt).toLocaleString("fr-FR")}`),
    h("button", { class: "danger", on: { click: async () => { if (confirm("Annuler le boss mondial (aucune récompense versée) ?") && await run(() => api("DELETE", "event"), "✅ Annulé.")) go("event"); } } }, "Annuler le boss")));
  else { const n = txt(), hp = num(20000), min = num(120);
    box.append(h("div", { class: "card" }, h("div", { class: "row" }, field("Nom du boss", n), field("PV", hp), field("Durée (minutes)", min),
      h("button", { class: "primary", on: { click: async () => { if (await run(() => api("POST", "event", { name: n.value, hp: Number(hp.value), minutes: Number(min.value) }), "✅ Boss lancé.")) go("event"); } } }, "Lancer")))); }
  return box;
}

async function viewAudit() {
  const rows = await api("GET", "audit");
  return h("div", {}, h("h2", {}, "Journal d'audit (100 dernières actions)"), h("table", {}, h("tr", {}, ["Date", "Admin", "Action", "Cible"].map((c) => h("th", {}, c))),
    rows.map((r) => h("tr", {}, h("td", {}, new Date(r.createdAt).toLocaleString("fr-FR")), h("td", {}, r.actorTag ?? "?"), h("td", {}, r.action), h("td", { class: "mut" }, [r.targetType, r.targetId].filter(Boolean).join(" ") )))));
}

const VIEWS = { players: ["👤 Joueurs", viewPlayers], monster: ["👹 Monstres", () => viewContent("monster")], gear: ["⚔️ Équipements", () => viewContent("gear")], dungeon: ["🏰 Donjons", () => viewContent("dungeon")],
  settings: ["⚙️ Réglages", viewSettings], event: ["🌍 Boss mondial", viewEvent], audit: ["📜 Journal", viewAudit] };
async function go(key) {
  for (const b of $("tabs").children) b.classList.toggle("on", b.dataset.key === key);
  try { $("main").replaceChildren(await VIEWS[key][1]()); } catch (e) { $("main").replaceChildren(h("p", {}, `❌ ${e.message}`)); }
}

try {
  me = await api("GET", "me");
  meta = await api("GET", "meta");
  $("who").textContent = `${me.user.name} • ${me.level}`;
  $("logout").hidden = false;
  $("logout").addEventListener("click", async () => { await api("POST", "logout", {}).catch(() => {}); location.reload(); });
  $("tabs").replaceChildren(...Object.entries(VIEWS).map(([key, [label]]) => h("button", { "data-key": key, on: { click: () => go(key) } }, label)));
  go("players");
} catch (e) {
  $("main").replaceChildren(e.status === 403 ? h("p", {}, "Accès refusé : il faut être Administrateur RPG sur le serveur.", " ", h("a", { href: "/login" }, "Changer de compte"))
    : h("p", {}, h("a", { href: "/login" }, "Se connecter avec Discord")));
}
