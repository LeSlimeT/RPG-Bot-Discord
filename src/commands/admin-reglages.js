import { SlashCommandBuilder, EmbedBuilder } from "discord.js";
import { adminPrelude } from "../services/admin-permissions.js";
import { writeAuditLog } from "../services/audit-log.js";
import { changeSetting, resetSetting, listSettings } from "../services/content-service.js";
import { SETTINGS, setting } from "../data/settings.js";

const keyOption = (o) => o.setName("reglage").setDescription("Le réglage.").setRequired(true).addChoices(...Object.entries(SETTINGS).map(([value, s]) => ({ name: s.label.slice(0, 100), value })));

export const data = new SlashCommandBuilder()
  .setName("admin-reglages")
  .setDescription("Règle le jeu sans redéployer : butin, prix, délais, régénération (Administrateur RPG).")
  .addSubcommand((s) => s.setName("voir").setDescription("Affiche tous les réglages."))
  .addSubcommand((s) => s.setName("modifier").setDescription("Change la valeur d'un réglage.").addStringOption(keyOption)
    .addNumberOption((o) => o.setName("valeur").setDescription("Nouvelle valeur (les chances et parts vont de 0 à 1 : 0.25 = 25 %).").setRequired(true)))
  .addSubcommand((s) => s.setName("reinitialiser").setDescription("Remet un réglage à sa valeur d'origine.").addStringOption(keyOption));

export async function execute(interaction) {
  if (!await adminPrelude(interaction)) return;
  const sub = interaction.options.getSubcommand();
  const log = (action, details) => writeAuditLog({ guildId: interaction.guildId, actor: interaction.user, action, targetType: "setting", targetId: details.key, details });
  try {
    if (sub === "voir") {
      const changed = await listSettings();
      await interaction.editReply({ embeds: [new EmbedBuilder().setColor(0x6d5dfc).setTitle("RÉGLAGES DU JEU").setDescription(Object.entries(SETTINGS)
        .map(([k, s]) => `**${s.label}**\n\`${k}\` = **${setting(k)}** ${changed.has(k) ? "(modifié)" : "(d'origine)"} • valeurs ${s.min} à ${s.max} • origine ${s.def}`).join("\n\n"))] });
      return;
    }
    const key = interaction.options.getString("reglage", true);
    if (sub === "modifier") {
      const value = interaction.options.getNumber("valeur", true);
      await changeSetting(key, value);
      await log("setting.change", { key, value });
      await interaction.editReply({ content: `**${SETTINGS[key].label}** : ${value}.` });
    } else {
      await resetSetting(key);
      await log("setting.reset", { key });
      await interaction.editReply({ content: `**${SETTINGS[key].label}** remis à ${SETTINGS[key].def}.` });
    }
  } catch (error) {
    if (error?.code === "INVALID_VALUE") { await interaction.editReply({ content: `Valeur refusée : elle doit être comprise entre ${SETTINGS[interaction.options.getString("reglage")].min} et ${SETTINGS[interaction.options.getString("reglage")].max}.` }); return; }
    throw error;
  }
}
