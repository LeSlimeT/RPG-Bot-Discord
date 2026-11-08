import { SlashCommandBuilder } from "discord.js";
import { adminPrelude, isAdmin } from "../services/admin-permissions.js";
import { writeAuditLog } from "../services/audit-log.js";
import { listCustomGear, createGear, updateGear, deleteContent } from "../services/content-service.js";
import { SLOTS, SLOT_LABEL } from "../data/gear.js";
import { describeBonus } from "../systems/gear.js";

const num = (o, name, label, min, max, required = false) => o.addIntegerOption((x) => x.setName(name).setDescription(label).setMinValue(min).setMaxValue(max).setRequired(required));
const bonuses = (s) => { num(s, "attaque", "Bonus d'attribut d'attaque (Force, Agilité ou Intelligence selon la classe).", 0, 500); num(s, "vitalite", "Bonus de Vitalité.", 0, 500); num(s, "perception", "Bonus de Perception.", 0, 500); num(s, "agilite", "Bonus d'Agilité.", 0, 500); return s; };
const slotOption = (o) => o.setName("emplacement").setDescription("Emplacement.").addChoices(...SLOTS.map((value) => ({ name: SLOT_LABEL[value], value })));

export const data = new SlashCommandBuilder()
  .setName("admin-equipement")
  .setDescription("Crée et gère les équipements (Administrateur RPG).")
  .addSubcommand((s) => bonuses(s.setName("creer").setDescription("Crée une pièce d'équipement (boutique et butin du palier).")
    .addStringOption((o) => o.setName("nom").setDescription("Nom (2 à 30 caractères).").setRequired(true).setMinLength(2).setMaxLength(30))
    .addStringOption((o) => slotOption(o).setRequired(true))
    .addIntegerOption((o) => o.setName("palier").setDescription("Palier 1 à 5 : décide du butin et de la gamme de prix.").setRequired(true).setMinValue(1).setMaxValue(5))
    .addIntegerOption((o) => o.setName("niveau_requis").setDescription("Niveau requis pour l'équiper.").setRequired(true).setMinValue(1).setMaxValue(100))
    .addIntegerOption((o) => o.setName("prix").setDescription("Prix en boutique (or).").setRequired(true).setMinValue(1).setMaxValue(10000000))
    .addStringOption((o) => o.setName("description").setDescription("Description courte.").setMaxLength(100))))
  .addSubcommand((s) => bonuses(s.setName("modifier").setDescription("Modifie ou désactive une pièce créée.")
    .addStringOption((o) => o.setName("piece").setDescription("La pièce.").setRequired(true).setAutocomplete(true))
    .addStringOption((o) => o.setName("nom").setDescription("Nouveau nom.").setMinLength(2).setMaxLength(30))
    .addIntegerOption((o) => o.setName("palier").setDescription("Nouveau palier.").setMinValue(1).setMaxValue(5))
    .addIntegerOption((o) => o.setName("niveau_requis").setDescription("Nouveau niveau requis.").setMinValue(1).setMaxValue(100))
    .addIntegerOption((o) => o.setName("prix").setDescription("Nouveau prix.").setMinValue(1).setMaxValue(10000000))
    .addStringOption((o) => o.setName("description").setDescription("Nouvelle description.").setMaxLength(100))
    .addBooleanOption((o) => o.setName("actif").setDescription("Faux pour la retirer de la boutique et du butin, Vrai pour la remettre."))))
  .addSubcommand((s) => s.setName("supprimer").setDescription("Supprime définitivement (refusé si encore utilisé : désactive-le alors).")
    .addStringOption((o) => o.setName("piece").setDescription("Lequel.").setRequired(true).setAutocomplete(true)))
  .addSubcommand((s) => s.setName("liste").setDescription("Liste les pièces créées."));

export async function autocomplete(interaction) {
  if (!await isAdmin(interaction)) { await interaction.respond([]); return; }
  const typed = String(interaction.options.getFocused()).toLowerCase();
  const rows = await listCustomGear();
  await interaction.respond(rows.filter((g) => g.name.toLowerCase().includes(typed)).slice(0, 25).map((g) => ({ name: `${g.name} (${SLOT_LABEL[g.slot]}, palier ${g.tier})${g.enabled ? "" : " — désactivée"}`, value: g.id })));
}

const messages = {
  IN_USE: "Encore utilisé (joueurs, donjon ou combat en cours) : désactive-le plutôt avec `actif:Faux`.",
  NOT_FOUND: "Pièce introuvable.", INVALID_NAME: "Nom invalide (2 à 30 caractères : lettres, chiffres, espaces, ' _ . -).",
  INVALID_SLOT: "Emplacement invalide.", INVALID_TIER: "Palier invalide (1 à 5).", INVALID_LEVEL: "Niveau requis invalide.",
  INVALID_PRICE: "Prix invalide.", INVALID_BONUS: "Il faut au moins un bonus, entre 1 et 500."
};
const line = (g) => `**${g.name}** — ${SLOT_LABEL[g.slot]}, palier ${g.tier}, niv. ${g.requiredLevel}+, ${g.price} or • ${describeBonus(g.bonus)}${g.enabled ? "" : " *(désactivée)*"}`;

export async function execute(interaction) {
  if (!await adminPrelude(interaction)) return;
  const sub = interaction.options.getSubcommand(), o = interaction.options;
  const log = (action, row) => writeAuditLog({ guildId: interaction.guildId, actor: interaction.user, action, targetType: "gear", targetId: row.id, details: row });
  try {
    if (sub === "liste") {
      const rows = await listCustomGear();
      await interaction.editReply({ content: rows.length ? rows.map(line).join("\n") : "Aucune pièce créée. Utilise `/admin-equipement creer`." });
      return;
    }
    if (sub === "supprimer") {
      const id = o.getString("piece", true);
      await deleteContent("gear", id);
      await log("gear.delete", { id });
      await interaction.editReply({ content: "Supprimé." });
      return;
    }
    const given = { name: o.getString("nom"), slot: o.getString("emplacement"), tier: o.getInteger("palier"), requiredLevel: o.getInteger("niveau_requis"), price: o.getInteger("prix"), description: o.getString("description"),
      bonus: { attack: o.getInteger("attaque"), vitality: o.getInteger("vitalite"), perception: o.getInteger("perception"), agility: o.getInteger("agilite") } };
    const patch = Object.fromEntries(Object.entries(given).filter(([k, v]) => v !== null && k !== "bonus"));
    const bonus = Object.fromEntries(Object.entries(given.bonus).filter(([, v]) => v !== null));
    if (sub === "creer") {
      const row = await createGear({ ...patch, bonus });
      await log("gear.create", row);
      await interaction.editReply({ content: `Pièce créée : ${line(row)}\nElle est en boutique et peut tomber en butin au palier ${row.tier}.` });
    } else {
      const row = await updateGear(o.getString("piece", true), { ...patch, bonus, enabled: o.getBoolean("actif") ?? undefined });
      await log("gear.update", row);
      await interaction.editReply({ content: `Pièce mise à jour : ${line(row)}` });
    }
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
