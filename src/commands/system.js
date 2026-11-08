import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { BOT_NAME, BOT_VERSION } from "../config/constants.js";

export const data = new SlashCommandBuilder()
  .setName("system")
  .setDescription("Affiche l'état et les informations du SYSTEM.");

export async function execute(interaction, client) {
  const embed = new EmbedBuilder()
    .setColor(0x6d5dfc)
    .setTitle("SYSTEM // INITIALISATION")
    .setDescription("Le système est en ligne. Votre progression commencera bientôt.")
    .addFields(
      { name: "Version", value: `v${BOT_VERSION}`, inline: true },
      { name: "Joueur", value: interaction.user.username, inline: true },
      { name: "Serveur", value: interaction.guild?.name ?? "DM", inline: true },
      { name: "Latence", value: client.ws.ping >= 0 ? `${client.ws.ping} ms` : "Mesure en cours", inline: true }
    )
    .setFooter({ text: `${BOT_NAME} • Phase 9 : économie` });
  await interaction.reply({ embeds: [embed], flags:MessageFlags.Ephemeral });
}
