import { SlashCommandBuilder } from "discord.js";
import { adminPrelude, isAdmin } from "../services/admin-permissions.js";
import { writeAuditLog } from "../services/audit-log.js";
import { listDungeons, createDungeon, updateDungeon, deleteContent } from "../services/content-service.js";
import { getMonsterById } from "../data/dungeons.js";
import { huntMonsters } from "../data/monsters.js";
import { DUNGEON_RANKS } from "../systems/admin-content.js";

const monsterOption = (o, name, label, required = false) => o.setName(name).setDescription(label).setRequired(required).setAutocomplete(true);
const fields = (s, required) => s
  .addStringOption((o) => o.setName("rang").setDescription("Rang du donjon.").setRequired(required).addChoices(...DUNGEON_RANKS.map((r) => ({ name: r, value: r }))))
  .addIntegerOption((o) => o.setName("niveau_requis").setDescription("Niveau requis.").setRequired(required).setMinValue(1).setMaxValue(100))
  .addIntegerOption((o) => o.setName("salles").setDescription("Salles de combat avant le boss (1 à 8).").setRequired(required).setMinValue(1).setMaxValue(8))
  .addStringOption((o) => monsterOption(o, "monstre1", "Monstre des salles de combat.", required))
  .addStringOption((o) => monsterOption(o, "boss", "Le boss final.", required))
  .addIntegerOption((o) => o.setName("xp_final").setDescription("XP bonus à la fin.").setRequired(required).setMinValue(0).setMaxValue(1000000))
  .addStringOption((o) => monsterOption(o, "monstre2", "Deuxième monstre possible (optionnel)."))
  .addStringOption((o) => monsterOption(o, "monstre3", "Troisième monstre possible (optionnel)."));

export const data = new SlashCommandBuilder()
  .setName("admin-donjon")
  .setDescription("Crée et gère les donjons (Administrateur RPG).")
  .addSubcommand((s) => fields(s.setName("creer").setDescription("Crée un donjon (solo et groupe).")
    .addStringOption((o) => o.setName("nom").setDescription("Nom (2 à 30 caractères).").setRequired(true).setMinLength(2).setMaxLength(30)), true))
  .addSubcommand((s) => fields(s.setName("modifier").setDescription("Modifie ou désactive un donjon créé.")
    .addStringOption((o) => o.setName("donjon").setDescription("Le donjon.").setRequired(true).setAutocomplete(true))
    .addStringOption((o) => o.setName("nom").setDescription("Nouveau nom.").setMinLength(2).setMaxLength(30))
    .addBooleanOption((o) => o.setName("actif").setDescription("Faux pour le retirer de /dungeon, Vrai pour le remettre.")), false))
  .addSubcommand((s) => s.setName("supprimer").setDescription("Supprime un donjon créé (refusé s'il est en cours d'exploration).")
    .addStringOption((o) => o.setName("donjon").setDescription("Le donjon.").setRequired(true).setAutocomplete(true)))
  .addSubcommand((s) => s.setName("liste").setDescription("Liste les donjons créés."));

export async function autocomplete(interaction) {
  if (!await isAdmin(interaction)) { await interaction.respond([]); return; }
  const f = interaction.options.getFocused(true), typed = String(f.value).toLowerCase();
  const list = f.name === "donjon" ? (await listDungeons()).map((d) => ({ name: `${d.name} (rang ${d.rank})${d.enabled ? "" : " — désactivé"}`, value: d.id }))
    : huntMonsters().map((m) => ({ name: `${m.name} (niv. ${m.level})`, value: m.id }));
  await interaction.respond(list.filter((o) => o.name.toLowerCase().includes(typed)).slice(0, 25));
}

const messages = {
  NOT_FOUND: "Donjon introuvable.", IN_USE: "Ce donjon est en cours d'exploration : désactive-le plutôt (`actif:Faux`).",
  INVALID_NAME: "Nom invalide (2 à 30 caractères : lettres, chiffres, espaces, ' _ . -).", INVALID_POOL: "Il faut 1 à 3 monstres de salle existants.",
  INVALID_BOSS: "Boss inconnu.", INVALID_RANK: "Rang invalide.", INVALID_LEVEL: "Niveau requis invalide.", INVALID_ROOMS: "1 à 8 salles.", INVALID_XP: "XP invalide."
};
const line = (d) => `**${d.name}** — rang ${d.rank}, niv. ${d.requiredLevel}+, ${d.rooms} salles (${d.pool.map((id) => getMonsterById(id)?.name ?? id).join(", ")}), boss : ${getMonsterById(d.boss)?.name ?? d.boss}, +${d.clearXp} XP${d.enabled ? "" : " *(désactivé)*"}`;

export async function execute(interaction) {
  if (!await adminPrelude(interaction)) return;
  const sub = interaction.options.getSubcommand(), o = interaction.options;
  const log = (action, row) => writeAuditLog({ guildId: interaction.guildId, actor: interaction.user, action, targetType: "dungeon", targetId: row.id, details: row });
  try {
    if (sub === "liste") {
      const rows = await listDungeons();
      await interaction.editReply({ content: rows.length ? rows.map(line).join("\n") : "Aucun donjon créé. Utilise `/admin-donjon creer`." });
      return;
    }
    if (sub === "supprimer") {
      const id = o.getString("donjon", true);
      await deleteContent("dungeon", id);
      await log("dungeon.delete", { id });
      await interaction.editReply({ content: "Donjon supprimé." });
      return;
    }
    const pool = ["monstre1", "monstre2", "monstre3"].map((k) => o.getString(k));
    const given = { name: o.getString("nom"), rank: o.getString("rang"), requiredLevel: o.getInteger("niveau_requis"), rooms: o.getInteger("salles"), boss: o.getString("boss"), clearXp: o.getInteger("xp_final"), pool: pool.some(Boolean) ? pool.filter(Boolean) : null };
    const patch = Object.fromEntries(Object.entries(given).filter(([, v]) => v !== null));
    if (sub === "creer") {
      const row = await createDungeon(patch);
      await log("dungeon.create", row);
      await interaction.editReply({ content: `Donjon créé : ${line(row)}\nIl est disponible dans \`/dungeon\` (solo et groupe).` });
    } else {
      const row = await updateDungeon(o.getString("donjon", true), { ...patch, enabled: o.getBoolean("actif") ?? undefined });
      await log("dungeon.update", row);
      await interaction.editReply({ content: `Donjon mis à jour : ${line(row)}` });
    }
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
