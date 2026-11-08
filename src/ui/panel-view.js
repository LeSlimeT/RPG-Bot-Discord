import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle, UserSelectMenuBuilder } from "discord.js";
import { env } from "../config/env.js";
import { SETTINGS, setting } from "../data/settings.js";
import { SLOT_LABEL } from "../data/gear.js";
import { getMonsterById } from "../data/dungeons.js";
import { CLASS_DEFS, ADVANCED_CLASSES, MONARCHS, getClassName } from "../data/classes.js";
import { ITEMS } from "../data/items.js";
import { RANK_ORDER } from "../data/monsters.js";
import { allGear, describeBonus, RARITIES } from "../systems/gear.js";
import { FORMS } from "../systems/panel-forms.js";
import { MONSTER_LEVELS, REQUIRED_LEVELS, CLEAR_XP, ROOMS, TIERS, STAT_LABEL, DUNGEON_RANKS, SLOTS, allMonsters, MONSTER_PAGE } from "../systems/content-draft.js";

const COLOR = 0x6d5dfc;
const row = (...c) => new ActionRowBuilder().addComponents(...c);
const btn = (id, label, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
const select = (id, placeholder, options) => new StringSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder).addOptions(options.slice(0, 25));
const back = (to = "panel:home") => btn(to, "⬅ Retour");
const view = (title, description, components, content) => ({ content: content ?? "", embeds: [new EmbedBuilder().setColor(COLOR).setTitle(`PANNEAU // ${title}`).setDescription(description)], components });

export const SECTIONS = { players: "👤 Joueurs", monster: "👹 Monstres", gear: "⚔️ Équipements", dungeon: "🏰 Donjons", settings: "⚙️ Réglages", event: "🌍 Boss mondial" };

export const homeView = (content) => view("ACCUEIL", "Choisis une rubrique. Toutes les actions sont enregistrées dans le journal d'audit.",
  [row(...Object.entries(SECTIONS).slice(0, 3).map(([k, l]) => btn(`panel:menu:${k}`, l, ButtonStyle.Primary))), row(...Object.entries(SECTIONS).slice(3).map(([k, l]) => btn(`panel:menu:${k}`, l, ButtonStyle.Primary)), ...(env.WEB_BASE_URL ? [new ButtonBuilder().setLabel("🌐 Dashboard web").setStyle(ButtonStyle.Link).setURL(`${env.WEB_BASE_URL.replace(/\/$/, "")}/admin`)] : []))], content);

// Discord rejects an empty value or placeholder, so they are only set when there is something to show.
const input = (id, label, { value, hint, optional } = {}) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label.slice(0, 45)).setStyle(TextInputStyle.Short).setRequired(!optional).setMaxLength(200);
  if (hint) t.setPlaceholder(hint.slice(0, 100));
  if (value) t.setValue(String(value).slice(0, 200));
  return row(t);
};
// current: the row being edited (prefills every field), or nothing for a creation.
export const modal = (id, kind, current = null, nameOf = (x) => x) => new ModalBuilder().setCustomId(id).setTitle(FORMS[kind].title)
  .addComponents(...FORMS[kind].fields.map((f) => input(f.id, f.label, { value: current ? f.get(current, nameOf) : "", hint: f.hint, optional: f.optional })));
export const simpleModal = (id, title, label, value = "") => new ModalBuilder().setCustomId(id).setTitle(title).addComponents(input("value", label, { value }));

// ---- content lists (monsters, gear, dungeons) ----
const LISTS = {
  monster: { title: "MONSTRES", empty: "Aucun monstre créé.", label: (m) => `${m.name} (niv. ${m.level})`,
    line: (m) => `**${m.name}** — niv. ${m.level}, ${m.hp} PV, att. ${m.attack}, déf. ${m.defense}, ${m.xp} XP` },
  gear: { title: "ÉQUIPEMENTS", empty: "Aucune pièce créée.", label: (g) => `${g.name} (${SLOT_LABEL[g.slot]}, palier ${g.tier})`,
    line: (g) => `**${g.name}** — ${SLOT_LABEL[g.slot]}, palier ${g.tier}, niv. ${g.requiredLevel}+, ${g.price} or • ${describeBonus(g.bonus)}${g.description ? `\n_${g.description}_` : ""}` },
  dungeon: { title: "DONJONS", empty: "Aucun donjon créé.", label: (d) => `${d.name} (rang ${d.rank})`,
    line: (d) => `**${d.name}** — rang ${d.rank}, niv. ${d.requiredLevel}+, ${d.rooms} salles (${d.pool.map((id) => getMonsterById(id)?.name ?? id).join(", ")}), boss : ${getMonsterById(d.boss)?.name ?? d.boss}, +${d.clearXp} XP` }
};

export function listView(kind, rows, content) {
  const l = LISTS[kind];
  const comps = [];
  if (rows.length) comps.push(row(select(`panel:pick:${kind}`, "Choisis un élément à gérer…", rows.map((r) => ({ label: `${l.label(r)}${r.enabled ? "" : " — désactivé"}`.slice(0, 100), value: r.id })))));
  comps.push(row(btn(`panel:new:${kind}`, "➕ Créer", ButtonStyle.Success), back()));
  return view(l.title, rows.length ? `${rows.length} élément(s) créé(s).${rows.length > 25 ? " Seuls les 25 premiers sont listés." : ""}` : `${l.empty} Utilise « Créer ».`, comps, content);
}

export const detailView = (kind, r, content) => view(LISTS[kind].title, `${LISTS[kind].line(r)}${r.enabled ? "" : "\n*Désactivé : invisible pour les joueurs.*"}`,
  [row(btn(`panel:edit:${kind}:${r.id}`, "✏️ Modifier", ButtonStyle.Primary), btn(`panel:tog:${kind}:${r.id}`, r.enabled ? "🚫 Désactiver" : "✅ Activer"), btn(`panel:del:${kind}:${r.id}`, "🗑 Supprimer", ButtonStyle.Danger), back(`panel:menu:${kind}`))], content);

export const confirmDeleteView = (kind, r) => view(LISTS[kind].title, `Supprimer définitivement ?\n${LISTS[kind].line(r)}\nRefusé si quelque chose en dépend (dans ce cas, désactive-le).`,
  [row(btn(`panel:delok:${kind}:${r.id}`, "Oui, supprimer", ButtonStyle.Danger), btn(`panel:pick:${kind}:${r.id}`, "Annuler"))]);

// ---- settings ----
export function settingsView(changed, content) {
  const lines = Object.entries(SETTINGS).map(([k, s]) => `**${s.label}** : **${setting(k)}** ${changed.has(k) ? "(modifié)" : "(d'origine)"} — plage ${s.min} à ${s.max}, origine ${s.def}`);
  return view("RÉGLAGES", lines.join("\n"), [row(select("panel:pick:settings", "Modifier un réglage…", Object.entries(SETTINGS).map(([value, s]) => ({ label: s.label.slice(0, 100), value })))), row(back())], content);
}
export const settingDetailView = (key, changed) => view("RÉGLAGES", `**${SETTINGS[key].label}**\nValeur : **${setting(key)}** ${changed ? "(modifiée)" : "(d'origine)"} • plage ${SETTINGS[key].min} à ${SETTINGS[key].max} • origine ${SETTINGS[key].def}`,
  [row(btn(`panel:edit:settings:${key}`, "✏️ Modifier", ButtonStyle.Primary), btn(`panel:rst:settings:${key}`, "↩ Réinitialiser", ButtonStyle.Secondary, !changed), back("panel:menu:settings"))]);

// ---- world boss ----
export const eventView = (event, content) => view("BOSS MONDIAL", event
  ? `**${event.name}** — ${event.hp} / ${event.maxHp} PV, fin <t:${Math.floor(event.endsAt.getTime() / 1000)}:R>`
  : "Aucun boss mondial en cours.", [row(btn("panel:new:event", "➕ Lancer un boss", ButtonStyle.Success, Boolean(event)), btn("panel:evcancel", "🛑 Annuler (sans récompense)", ButtonStyle.Danger, !event), back())], content);

// ---- players ----
export const playersView = (content) => view("JOUEURS", "Choisis le joueur à gérer.", [row(new UserSelectMenuBuilder().setCustomId("panel:usr").setPlaceholder("Choisis un joueur…")), row(back())], content);

export function playerView(p, userId, content) {
  return view(`JOUEUR // ${p.characterName}`,
    `Niveau **${p.level}** (XP ${p.experience}) • rang **${p.rank}** • ${getClassName(p.className)}\nPV ${p.currentHp}/${p.maxHp} • PM ${p.currentMp}/${p.maxMp} • or **${p.gold}** • points libres ${p.unspentPoints}\nFOR ${p.strength} • AGI ${p.agility} • INT ${p.intelligence} • VIT ${p.vitality} • PER ${p.perception}\nTour : étage ${p.towerFloor} • PvP ${p.pvpWins} V / ${p.pvpLosses} D\n${p.skills.length} compétence(s) • ${p.gear.length} pièce(s) • ${p.inventory.filter((i) => i.quantity > 0).length} type(s) d'objet`,
    [row(btn(`panel:pa:level:${userId}`, "Niveau"), btn(`panel:pa:gold:${userId}`, "Or"), btn(`panel:pa:rank:${userId}`, "Rang"), btn(`panel:pa:class:${userId}`, "Classe"), btn(`panel:pa:item:${userId}`, "Objet")),
      row(btn(`panel:pa:gear:${userId}`, "Équipement"), btn(`panel:pa:reset:${userId}`, "⚠ Reset", ButtonStyle.Danger), btn("panel:menu:players", "⬅ Retour"))], content);
}

const classOptions = () => [...Object.entries(CLASS_DEFS), ...Object.entries(ADVANCED_CLASSES), ...Object.entries(MONARCHS)].map(([value, c]) => ({ label: c.name, value }));
export function playerChoiceView(action, userId) {
  const id = `panel:ps:${action}:${userId}`;
  const menu = action === "rank" ? select(id, "Nouveau rang…", RANK_ORDER.map((r) => ({ label: r, value: r })))
    : action === "class" ? select(id, "Nouvelle classe (changer de famille réinitialise les compétences)…", classOptions())
    : action === "item" ? select(id, "Objet à donner…", Object.values(ITEMS).flatMap((i) => [{ label: `${i.name} ×1`, value: `${i.id}|1` }, { label: `${i.name} ×10`, value: `${i.id}|10` }]))
    : select(id, "Pièce à donner…", allGear().map((g) => ({ label: `${g.name} (palier ${g.tier})`.slice(0, 100), value: g.id })));
  return view("JOUEUR", { rank: "Choisis le nouveau rang.", class: "Choisis la nouvelle classe.", item: "Choisis l'objet et la quantité.", gear: "Choisis la pièce (les 25 premières du catalogue)." }[action], [row(menu), row(btn(`panel:usr:${userId}`, "⬅ Retour"))]);
}
export const rarityView = (userId, gearId) => view("JOUEUR", "Choisis la rareté de la pièce.",
  [row(select(`panel:pg:${userId}:${gearId}`, "Rareté…", Object.entries(RARITIES).map(([value, r]) => ({ label: r.label, value })))), row(btn(`panel:usr:${userId}`, "⬅ Retour"))]);
export const resetConfirmView = (userId) => view("JOUEUR", "⚠ **Reset complet** : niveau, classe, attributs, or, objets, équipement, compétences, quêtes, Tour et PvP sont effacés (nom et guilde conservés). L'état précédent est archivé dans le journal d'audit. Réservé à l'Administrateur principal.",
  [row(btn(`panel:resetok:${userId}`, "Oui, remettre à zéro", ButtonStyle.Danger), btn(`panel:usr:${userId}`, "Annuler"))]);

// ---- create / edit wizard (monsters, gear, dungeons): drop-down menus instead of typed numbers ----
export const TEXT_FIELDS = { monster: ["name", "attack", "defense", "hp", "xp"], gear: ["name", "price", "description"], dungeon: ["name"] };
const opts = (list, cur, label = (v) => String(v)) => list.map((v) => ({ label: label(v), value: String(v), default: v === cur }));
const menu = (id, placeholder, options) => row(select(id, placeholder, options));
const monsterPage = (mpage) => allMonsters().slice(mpage * MONSTER_PAGE, (mpage + 1) * MONSTER_PAGE);
export const monsterPageIds = (mpage) => monsterPage(mpage).map((m) => m.id);
export const monsterPages = () => Math.max(1, Math.ceil(allMonsters().length / MONSTER_PAGE));

export function draftView(kind, st, content) {
  const d = st.draft, id = (f) => `panel:dr:${kind}:${f}`, title = `${{ monster: "MONSTRE", gear: "ÉQUIPEMENT", dungeon: "DONJON" }[kind]} — ${st.editId ? "MODIFIER" : "CRÉER"}`;
  const actions = (...extra) => row(...extra, btn(`panel:dn:${kind}`, kind === "dungeon" ? "✏️ Nom" : kind === "gear" ? "✏️ Nom, prix…" : "✏️ Nom et stats"), btn(`panel:dok:${kind}`, st.editId ? "💾 Enregistrer" : "✅ Créer", ButtonStyle.Success), btn(`panel:dno:${kind}`, "Annuler", ButtonStyle.Danger));
  const name = d.name || "*(sans nom : clique sur ✏️)*";
  if (kind === "monster") return view(title, `**${name}** — niveau ${d.level}\nPV **${d.hp}** • Attaque **${d.attack}** • Défense **${d.defense}** • XP **${d.xp}**\n_Choisir un niveau recalcule PV, attaque, défense et XP ; ✏️ les ajuste un par un._`,
    [menu(id("level"), "Niveau du monstre…", opts(MONSTER_LEVELS, d.level, (v) => `Niveau ${v}`)), actions()], content);
  if (kind === "gear") {
    const bonus = Object.entries(d.bonus).map(([k, n]) => `${STAT_LABEL[k]} +${n}`).join(" • ") || "aucun (choisis une statistique)";
    return view(title, `**${name}**${d.description ? ` — _${d.description}_` : ""}\n${SLOT_LABEL[d.slot]} • palier ${d.tier} • niveau requis ${d.requiredLevel} • ${d.price} or\nBonus : ${bonus}\n_Le palier propose un niveau et un prix (modifiables) ; chaque statistique se règle avec son menu._`,
      [menu(id("slot"), "Emplacement…", opts(SLOTS, d.slot, (v) => SLOT_LABEL[v])), menu(id("tier"), "Palier…", opts(TIERS, d.tier, (v) => `Palier ${v}`)),
        menu(id("rlevel"), "Niveau requis…", opts(REQUIRED_LEVELS, d.requiredLevel, (v) => `Niveau ${v}`)),
        menu(id("stat"), "Régler les points d'une statistique…", Object.entries(STAT_LABEL).map(([value, label]) => ({ label: `${label}${d.bonus[value] ? ` (actuel : +${d.bonus[value]})` : ""}`, value }))), actions()], content);
  }
  const names = (ids) => ids.map((m) => getMonsterById(m)?.name ?? m).join(", ") || "aucun";
  const head = `**${name}** — rang ${d.rank} • niveau ${d.requiredLevel}+ • ${d.rooms} salles • +${d.clearXp} XP final\nMonstres des salles : ${names(d.pool)}\nBoss final : ${d.boss ? names([d.boss]) : "aucun"}`;
  if (st.page === 0) return view(title, `${head}\n_Page 1/2 : réglages. Page 2 : les monstres._`, [menu(id("rank"), "Rang…", opts(DUNGEON_RANKS, d.rank, (v) => `Rang ${v}`)),
    menu(id("rlevel"), "Niveau requis…", opts(REQUIRED_LEVELS, d.requiredLevel, (v) => `Niveau ${v}`)), menu(id("rooms"), "Nombre de salles…", opts(ROOMS, d.rooms, (v) => `${v} salle${v > 1 ? "s" : ""}`)),
    menu(id("xp"), "XP de clôture…", opts(CLEAR_XP, d.clearXp, (v) => `+${v} XP`)), actions(btn(`panel:dp:dungeon:1`, "➡ Monstres", ButtonStyle.Primary))], content);
  const page = monsterPage(st.mpage), pages = monsterPages(), label = (m) => `${m.name} (niv. ${m.level})`.slice(0, 100);
  const pool = new StringSelectMenuBuilder().setCustomId(id("pool")).setPlaceholder("Monstres des salles (jusqu'à 3)…").setMinValues(0).setMaxValues(Math.min(3, page.length || 1))
    .addOptions(page.map((m) => ({ label: label(m), value: m.id, default: d.pool.includes(m.id) })));
  const boss = select(id("boss"), "Boss final…", page.map((m) => ({ label: label(m), value: m.id, default: d.boss === m.id })));
  const nav = [btn("panel:dp:dungeon:0", "⬅ Réglages")];
  if (pages > 1) nav.push(btn("panel:dp:dungeon:mprev", "◀", ButtonStyle.Secondary, st.mpage === 0), btn("panel:dp:dungeon:mnext", `▶ (${st.mpage + 1}/${pages})`, ButtonStyle.Secondary, st.mpage >= pages - 1));
  return view(title, `${head}\n_Page 2/2 : coche jusqu'à 3 monstres pour les salles et choisis le boss. ${pages > 1 ? "Les monstres sont listés par niveau, page par page." : ""}_`, [row(pool), row(boss), row(...nav), actions()], content);
}

// Modal of the text fields of a draft (every number has its own field).
export function draftModal(kind, d) {
  const F = { name: ["Nom", d.name], attack: ["Attaque", d.attack], defense: ["Défense", d.defense], hp: ["PV", d.hp], xp: ["XP donnée", d.xp], price: ["Prix", d.price], description: ["Description (optionnel)", d.description] };
  return new ModalBuilder().setCustomId(`panel:dm:${kind}`).setTitle({ monster: "Monstre", gear: "Équipement", dungeon: "Donjon" }[kind])
    .addComponents(...TEXT_FIELDS[kind].map((f) => input(f, F[f][0], { value: String(F[f][1] ?? ""), optional: f === "description" })));
}
