import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, StringSelectMenuBuilder } from "discord.js";
import { env } from "../config/env.js";
import { menuId } from "../systems/menu.js";
import { currentHpOf, currentMpOf } from "../systems/health.js";
import { pieceLabel, upgradeChance } from "../systems/gear.js";
import { MAX_UPGRADE } from "../services/gear-service.js";
import { allDungeons } from "../data/dungeons.js";
import { huntMonsters } from "../data/monsters.js";
import { describeItem } from "../data/items.js";
import { getClassName } from "../data/classes.js";
import { PARTY_MAX } from "../systems/party.js";
import { gearEmbed } from "../commands/gear.js";
import { questEmbed } from "../commands/quests.js";
import { towerEmbed } from "../commands/tower.js";
import { inventoryEmbed } from "../commands/inventory.js";
import { profileEmbed } from "../commands/profile.js";
import { STATS } from "../systems/progression.js";
import { skillsEmbed, lockOf } from "../commands/skills.js";
import { MAX_SKILL_LEVEL } from "../data/classes.js";
import { levelCost } from "../systems/awakening.js";

const row = (...c) => new ActionRowBuilder().addComponents(...c);
const btn = (action, label, { arg, style = ButtonStyle.Secondary, disabled = false } = {}) =>
  new ButtonBuilder().setCustomId(menuId(action, arg)).setLabel(label).setStyle(style).setDisabled(disabled);
const select = (action, placeholder, options) => row(new StringSelectMenuBuilder().setCustomId(menuId(action)).setPlaceholder(placeholder).addOptions(options.slice(0, 25)));
// Link to the web space, only when the dashboard is enabled (WEB_BASE_URL set).
const webLink = () => (env.WEB_BASE_URL ? [new ButtonBuilder().setLabel("🌐 Espace web").setStyle(ButtonStyle.Link).setURL(env.WEB_BASE_URL)] : []);
export const backButton = () => btn("home", "🏠 Menu");
const page = (embeds, components, content = "") => ({ content, embeds, components });

export function homeView(player, content = "") {
  const embed = new EmbedBuilder().setColor(0x6d5dfc).setTitle(`MENU // ${player.characterName}`)
    .setDescription(`${getClassName(player.className)} • rang **${player.rank}** • niveau **${player.level}**\n❤️ ${currentHpOf(player)} / ${player.maxHp} • 💧 ${currentMpOf(player)} / ${player.maxMp} • 💰 ${player.gold} or • Tour : étage ${player.towerFloor}`)
    .setFooter({ text: "Tout ce menu est privé. Les commandes /shop, /gear, /quests, /tower, /dungeon… restent disponibles." });
  const p = ButtonStyle.Primary;
  return page([embed], [
    row(btn("shop", "🛒 Boutique", { style: p }), btn("gear", "⚔️ Équipement", { style: p }), btn("inv", "🎒 Inventaire", { style: p }), btn("profile", "👤 Profil", { style: p }), ...webLink()),
    row(btn("quests", "📜 Quêtes", { style: p }), btn("tower", "🗼 Tour", { style: p }), btn("dungeons", "🏰 Donjons", { style: p }), btn("hunts", "👹 Chasse", { style: p }), btn("skills", "📖 Compétences", { style: p }))
  ], content);
}

// selected: the piece being managed. Its buttons are re-validated server-side on click.
export function gearView(data, selected = null, content = "") {
  const { pieces } = data;
  const components = [];
  if (pieces.length) components.push(select("gpick", "Choisir une pièce à gérer…", pieces.map((p) => ({
    label: `${pieceLabel(p.def, p.rarity, p.upgrade)}${p.slot ? " (équipé)" : ""}`.slice(0, 100), value: p.id, default: p.id === selected?.id }))));
  if (selected) {
    const maxed = selected.upgrade >= MAX_UPGRADE;
    components.push(row(
      selected.slot ? btn("gun", "Retirer", { arg: selected.id }) : btn("geq", "Équiper", { arg: selected.id, style: ButtonStyle.Success }),
      btn("gup", maxed ? "Niveau max" : `Améliorer (${Math.round(upgradeChance(selected.upgrade) * 100)} %)`, { arg: selected.id, style: ButtonStyle.Primary, disabled: maxed }),
      btn("guc", "💎 + cristal", { arg: selected.id, disabled: maxed }),
      btn("gsl", "Vendre", { arg: selected.id, style: ButtonStyle.Danger, disabled: Boolean(selected.slot) })));
  }
  components.push(row(btn("shop", "🛒 Boutique"), backButton()));
  return page([gearEmbed(data)], components, content);
}

export const questsView = (board, content = "") => page([questEmbed(board)], [row(btn("claim", "🎁 Tout réclamer", { style: ButtonStyle.Success }), backButton())], content);

export function towerView(profile, content = "") {
  const embed = towerEmbed(profile);
  return page(embed ? [embed] : [], [row(btn("climb", "⚔️ Monter", { style: ButtonStyle.Danger, disabled: !embed }), btn("top", "🏆 Classement"), backButton())], embed ? content : "Tu as atteint le sommet de la Tour.");
}

export function topView(rows) {
  const text = rows.length ? rows.map((p, i) => `**${i + 1}.** ${p.characterName} — Étage ${p.towerFloor} • Niv. ${p.level}`).join("\n") : "Personne n'a encore gravi la Tour.";
  return page([new EmbedBuilder().setColor(0x3498db).setTitle("TOUR // TOP 10").setDescription(text)], [row(btn("tower", "⬅ Tour"), backButton())]);
}

export function dungeonsView(selected = null, content = "") {
  const list = allDungeons();
  const embed = new EmbedBuilder().setColor(0x9b59b6).setTitle("DONJONS // SYSTEM")
    .setDescription(list.map((d) => `**${d.name}** — rang ${d.rank} • niveau ${d.requiredLevel}+ • ${d.rooms} salles`).join("\n").slice(0, 4000) || "Aucun donjon.")
    .setFooter({ text: `Solo, ou en groupe jusqu'à ${PARTY_MAX} joueurs (le salon est annoncé publiquement).` });
  const components = [];
  if (list.length) components.push(select("dpick", "Choisir un donjon…", list.map((d) => ({ label: `${d.name} (rang ${d.rank})`.slice(0, 100), description: `niv. ${d.requiredLevel}+`, value: d.id, default: d.id === selected?.id }))));
  if (selected) components.push(row(btn("dso", `Solo : ${selected.name}`.slice(0, 80), { arg: selected.id, style: ButtonStyle.Danger }), btn("dgr", "Groupe", { arg: selected.id, style: ButtonStyle.Primary })));
  components.push(row(backButton()));
  return page([embed], components, content);
}

export function huntsView(content = "") {
  const list = huntMonsters();
  const embed = new EmbedBuilder().setColor(0xe74c3c).setTitle("CHASSE // SYSTEM")
    .setDescription(list.map((m) => `**${m.name}** — niv. ${m.level} • ${m.hp} PV • +${m.xp} XP`).join("\n").slice(0, 4000) || "Aucun monstre.")
    .setFooter({ text: "Choisis un monstre : le combat démarre tout de suite." });
  const components = [];
  if (list.length) components.push(select("hpick", "Affronter un monstre…", list.map((m) => ({ label: `${m.name} (niv. ${m.level})`.slice(0, 100), value: m.id }))));
  components.push(row(backButton()));
  return page([embed], components, content);
}

// One menu to learn or upgrade a skill right from the list: only skills that are unlocked and not maxed are offered.
export function skillsView(sheet, content = "") {
  const offers = sheet.tree.filter((s) => !lockOf(s, sheet) && (sheet.current[s.id] ?? 0) < MAX_SKILL_LEVEL);
  const components = [];
  if (offers.length) components.push(select("learn", `Apprendre / améliorer (${sheet.free} pt disponible${sheet.free > 1 ? "s" : ""})…`, offers.map((s) => {
    const lvl = sheet.current[s.id] ?? 0;
    return { label: `${s.slot}. ${s.name} → niv. ${lvl + 1}`.slice(0, 100), description: `${levelCost(s, lvl + 1)} pt`, value: String(s.slot) };
  })));
  components.push(row(backButton()));
  return page([skillsEmbed(sheet)], components, content);
}

// Profile with the point allocation built in: pick an attribute, then +1 / +5 / all. `stat` is the attribute being raised.
export function profileView(player, gb, stat = null, content = "") {
  const free = player.unspentPoints, components = [];
  if (free > 0 || stat) components.push(select("ppick", free > 0 ? `Répartir tes ${free} point${free > 1 ? "s" : ""}…` : "Aucun point à répartir", Object.entries(STATS).map(([value, label]) => ({ label, value, default: value === stat }))));
  if (stat) components.push(row(btn("pone", `+1 ${STATS[stat]}`, { arg: stat, style: ButtonStyle.Success, disabled: free < 1 }), btn("pfive", "+5", { arg: stat, style: ButtonStyle.Success, disabled: free < 1 }), btn("pall", `Tout (${free})`, { arg: stat, style: ButtonStyle.Primary, disabled: free < 1 })));
  components.push(row(btn("gear", "⚔️ Équipement"), btn("skills", "📖 Compétences"), backButton()));
  return page([profileEmbed(player, gb)], components, content);
}

export function inventoryView(data, content = "") {
  const potions = data.items.filter(({ item }) => item.type === "POTION");
  const components = [];
  if (potions.length) components.push(select("use", "Boire une potion…", potions.map(({ item, qty }) => ({ label: `${item.name} ×${qty}`.slice(0, 100), description: describeItem(item).slice(0, 100), value: item.id }))));
  components.push(row(btn("shop", "🛒 Boutique"), backButton()));
  return page([inventoryEmbed(data)], components, content);
}
