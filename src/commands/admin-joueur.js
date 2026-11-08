import { SlashCommandBuilder, EmbedBuilder } from "discord.js";
import { adminPrelude, isAdmin } from "../services/admin-permissions.js";
import { writeAuditLog } from "../services/audit-log.js";
import * as svc from "../services/admin-player-service.js";
import { CLASS_DEFS, ADVANCED_CLASSES, MONARCHS, getClassName } from "../data/classes.js";
import { ITEMS } from "../data/items.js";
import { RANK_ORDER } from "../data/monsters.js";
import { allGear, RARITIES } from "../systems/gear.js";
import { MAX_LEVEL } from "../systems/progression.js";

const player = (o) => o.addUserOption((x) => x.setName("joueur").setDescription("Le joueur ciblé.").setRequired(true));
const classChoices = [...Object.entries(CLASS_DEFS).map(([id, c]) => [id, c.name]), ...Object.entries(ADVANCED_CLASSES).map(([id, c]) => [id, c.name]), ...Object.entries(MONARCHS).map(([id, c]) => [id, c.name])]
  .map(([value, name]) => ({ name, value }));

export const data = new SlashCommandBuilder()
  .setName("admin-joueur")
  .setDescription("Administration des joueurs (Administrateur RPG).")
  .addSubcommand((s) => player(s.setName("info").setDescription("Fiche complète d'un joueur.")))
  .addSubcommand((s) => player(s.setName("niveau").setDescription("Monte un joueur à un niveau supérieur (+3 points par niveau)."))
    .addIntegerOption((o) => o.setName("niveau").setDescription("Nouveau niveau.").setMinValue(2).setMaxValue(MAX_LEVEL).setRequired(true)))
  .addSubcommand((s) => player(s.setName("rang").setDescription("Change le rang du joueur."))
    .addStringOption((o) => o.setName("rang").setDescription("Nouveau rang.").setRequired(true).addChoices(...RANK_ORDER.map((r) => ({ name: r, value: r })))))
  .addSubcommand((s) => player(s.setName("classe").setDescription("Change la classe (changer de famille de classe réinitialise ses compétences)."))
    .addStringOption((o) => o.setName("classe").setDescription("Nouvelle classe.").setRequired(true).addChoices(...classChoices)))
  .addSubcommand((s) => player(s.setName("or").setDescription("Ajoute ou retire de l'or (nombre négatif pour retirer)."))
    .addIntegerOption((o) => o.setName("montant").setDescription("Montant.").setRequired(true).setMinValue(-100000000).setMaxValue(100000000)))
  .addSubcommand((s) => player(s.setName("objet").setDescription("Donne un objet (potion, cristal…)."))
    .addStringOption((o) => o.setName("objet").setDescription("Objet à donner.").setRequired(true).setAutocomplete(true))
    .addIntegerOption((o) => o.setName("quantite").setDescription("Quantité (1 par défaut).").setMinValue(1).setMaxValue(9999)))
  .addSubcommand((s) => player(s.setName("equipement").setDescription("Donne une pièce d'équipement."))
    .addStringOption((o) => o.setName("piece").setDescription("Pièce à donner.").setRequired(true).setAutocomplete(true))
    .addStringOption((o) => o.setName("rarete").setDescription("Rareté (Commun par défaut).").addChoices(...Object.entries(RARITIES).map(([value, r]) => ({ name: r.label, value })))))
  .addSubcommand((s) => player(s.setName("reset").setDescription("Remet le personnage à zéro (Administrateur principal). L'état précédent est archivé."))
    .addBooleanOption((o) => o.setName("confirmer").setDescription("Mets Vrai pour confirmer : niveau, classe, or, objets et équipement sont effacés.").setRequired(true)));

export async function autocomplete(interaction) {
  if (!await isAdmin(interaction)) { await interaction.respond([]); return; }
  const f = interaction.options.getFocused(true), typed = String(f.value).toLowerCase();
  const list = f.name === "objet" ? Object.values(ITEMS).map((i) => ({ name: i.name, value: i.id }))
    : f.name === "piece" ? allGear().map((g) => ({ name: `${g.name} (palier ${g.tier})`, value: g.id })) : [];
  await interaction.respond(list.filter((o) => o.name.toLowerCase().includes(typed)).slice(0, 25));
}

const messages = {
  NO_PLAYER: "Ce joueur n'a pas de personnage sur ce serveur.",
  LEVEL_NOT_HIGHER: "Le niveau doit être supérieur au niveau actuel (pour redescendre, utilise `reset`).",
  STALE_PLAYER: "Le joueur a changé pendant l'opération : réessaie.",
  INVALID_CLASS: "Classe inconnue.", INVALID_RANK: "Rang inconnu.", INVALID_AMOUNT: "Montant invalide.", INVALID_ITEM: "Objet inconnu.",
  NOT_ENOUGH_GOLD: "Le joueur n'a pas assez d'or pour ce retrait.",
  IN_RUN: "Ce joueur est dans un donjon ou dans la Tour : attends la fin de son aventure."
};

export async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  if (!await adminPrelude(interaction, sub === "reset" ? "PRINCIPAL_ADMIN" : "RPG_ADMIN")) return;
  const target = interaction.options.getUser("joueur", true);
  const ids = { guildId: interaction.guildId, discordUserId: target.id };
  const log = (action, details) => writeAuditLog({ guildId: interaction.guildId, actor: interaction.user, action, targetType: "player", targetId: target.id, details });
  try {
    let text, details;
    if (sub === "info") {
      const p = await svc.getPlayerInfo(ids);
      await interaction.editReply({ embeds: [new EmbedBuilder().setColor(0x6d5dfc).setTitle(`${p.characterName} — ${target.username}`).setDescription(
        `Niveau **${p.level}** (XP ${p.experience}) • rang **${p.rank}** • ${getClassName(p.className)}\nPV ${p.currentHp}/${p.maxHp} • PM ${p.currentMp}/${p.maxMp} • or **${p.gold}** • points libres ${p.unspentPoints}\nFOR ${p.strength} • AGI ${p.agility} • INT ${p.intelligence} • VIT ${p.vitality} • PER ${p.perception}\nTour : étage ${p.towerFloor} • PvP ${p.pvpWins} V / ${p.pvpLosses} D\n${p.skills.length} compétence(s) • ${p.gear.length} pièce(s) d'équipement • ${p.inventory.filter((i) => i.quantity > 0).length} type(s) d'objet`)] });
      return;
    }
    if (sub === "niveau") { const r = await svc.setLevel(ids, interaction.options.getInteger("niveau", true)); details = r; text = `**${r.name}** passe du niveau ${r.from} au niveau ${r.to} (+${r.points} points).`; }
    else if (sub === "rang") { const r = await svc.setRank(ids, interaction.options.getString("rang", true)); details = r; text = `**${r.name}** : rang ${r.from} → **${r.to}**.`; }
    else if (sub === "classe") { const r = await svc.setClass(ids, interaction.options.getString("classe", true)); details = r; text = `**${r.name}** devient **${r.to}**.${r.skillsReset ? " Ses compétences ont été réinitialisées." : ""}`; }
    else if (sub === "or") { const r = await svc.addGold(ids, interaction.options.getInteger("montant", true)); details = { amount: interaction.options.getInteger("montant"), gold: r.gold }; text = `**${r.name}** a maintenant **${r.gold}** or.`; }
    else if (sub === "objet") { const r = await svc.giveItem(ids, interaction.options.getString("objet", true), interaction.options.getInteger("quantite") ?? 1); details = r; text = `${r.qty} × ${r.item} donné(s) à **${r.name}**.`; }
    else if (sub === "equipement") { const r = await svc.giveGear(ids, interaction.options.getString("piece", true), interaction.options.getString("rarete") ?? "COMMON"); details = r; text = `**${r.piece}** [${r.rarity}] donné à **${r.name}**.`; }
    else {
      if (!interaction.options.getBoolean("confirmer", true)) { await interaction.editReply({ content: "Reset annulé : mets `confirmer` à Vrai pour l'exécuter." }); return; }
      const before = await svc.resetPlayer(ids);
      await log("player.reset", { snapshot: before }); // full previous state, kept so a mistake can be restored by hand
      await interaction.editReply({ content: `**${before.characterName}** a été remis à zéro (niveau ${before.level} → 1). L'ancien état est archivé dans le journal d'audit.` });
      return;
    }
    await log(`player.${sub}`, details);
    await interaction.editReply({ content: text });
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
