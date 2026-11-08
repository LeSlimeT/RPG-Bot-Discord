import { SlashCommandBuilder } from "discord.js";
import { adminPrelude, isAdmin } from "../services/admin-permissions.js";
import { writeAuditLog } from "../services/audit-log.js";
import { listMonsters, createMonster, updateMonster, deleteContent } from "../services/content-service.js";

const stat = (o, name, label, min, max, required) => o.addIntegerOption((x) => x.setName(name).setDescription(label).setMinValue(min).setMaxValue(max).setRequired(required));
const fields = (s, required) => {
  stat(s, "niveau", "Niveau du monstre.", 1, 200, required); stat(s, "pv", "Points de vie.", 1, 10000000, required);
  stat(s, "attaque", "Attaque.", 0, 100000, required); stat(s, "defense", "Défense.", 0, 100000, required); stat(s, "xp", "XP donnée.", 0, 1000000, required);
  return s;
};

export const data = new SlashCommandBuilder()
  .setName("admin-monstre")
  .setDescription("Crée et gère les monstres de /hunt (Administrateur RPG).")
  .addSubcommand((s) => fields(s.setName("creer").setDescription("Crée un monstre.")
    .addStringOption((o) => o.setName("nom").setDescription("Nom (2 à 30 caractères).").setRequired(true).setMinLength(2).setMaxLength(30)), true))
  .addSubcommand((s) => fields(s.setName("modifier").setDescription("Modifie ou désactive un monstre créé.")
    .addStringOption((o) => o.setName("monstre").setDescription("Le monstre.").setRequired(true).setAutocomplete(true))
    .addStringOption((o) => o.setName("nom").setDescription("Nouveau nom.").setMinLength(2).setMaxLength(30))
    .addBooleanOption((o) => o.setName("actif").setDescription("Faux pour le retirer de /hunt, Vrai pour le remettre.")), false))
  .addSubcommand((s) => s.setName("supprimer").setDescription("Supprime définitivement (refusé si encore utilisé : désactive-le alors).")
    .addStringOption((o) => o.setName("monstre").setDescription("Lequel.").setRequired(true).setAutocomplete(true)))
  .addSubcommand((s) => s.setName("liste").setDescription("Liste les monstres créés."));

export async function autocomplete(interaction) {
  if (!await isAdmin(interaction)) { await interaction.respond([]); return; }
  const typed = String(interaction.options.getFocused()).toLowerCase();
  const rows = await listMonsters();
  await interaction.respond(rows.filter((m) => m.name.toLowerCase().includes(typed)).slice(0, 25).map((m) => ({ name: `${m.name} (niv. ${m.level})${m.enabled ? "" : " — désactivé"}`, value: m.id })));
}

const messages = {
  IN_USE: "Encore utilisé (joueurs, donjon ou combat en cours) : désactive-le plutôt avec `actif:Faux`.",
  NOT_FOUND: "Monstre introuvable.", INVALID_NAME: "Nom invalide (2 à 30 caractères : lettres, chiffres, espaces, ' _ . -).",
  INVALID_LEVEL: "Niveau invalide.", INVALID_HP: "PV invalides.", INVALID_ATTACK: "Attaque invalide.", INVALID_DEFENSE: "Défense invalide.", INVALID_XP: "XP invalide."
};
const line = (m) => `**${m.name}** — niv. ${m.level}, ${m.hp} PV, att. ${m.attack}, déf. ${m.defense}, ${m.xp} XP${m.enabled ? "" : " *(désactivé)*"}`;

export async function execute(interaction) {
  if (!await adminPrelude(interaction)) return;
  const sub = interaction.options.getSubcommand(), o = interaction.options;
  const log = (action, row) => writeAuditLog({ guildId: interaction.guildId, actor: interaction.user, action, targetType: "monster", targetId: row.id, details: row });
  try {
    if (sub === "liste") {
      const rows = await listMonsters();
      await interaction.editReply({ content: rows.length ? rows.map(line).join("\n") : "Aucun monstre créé. Utilise `/admin-monstre creer`." });
      return;
    }
    if (sub === "supprimer") {
      const id = o.getString("monstre", true);
      await deleteContent("monster", id);
      await log("monster.delete", { id });
      await interaction.editReply({ content: "Supprimé." });
      return;
    }
    const input = { name: o.getString("nom"), level: o.getInteger("niveau"), hp: o.getInteger("pv"), attack: o.getInteger("attaque"), defense: o.getInteger("defense"), xp: o.getInteger("xp") };
    if (sub === "creer") {
      const row = await createMonster(input);
      await log("monster.create", row);
      await interaction.editReply({ content: `Monstre créé : ${line(row)}\nIl est disponible dans \`/hunt\`.` });
    } else {
      const patch = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== null));
      const row = await updateMonster(o.getString("monstre", true), { ...patch, enabled: o.getBoolean("actif") ?? undefined });
      await log("monster.update", row);
      await interaction.editReply({ content: `Monstre mis à jour : ${line(row)}` });
    }
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
