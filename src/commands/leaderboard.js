import { SlashCommandBuilder, EmbedBuilder } from "discord.js";
import { getLeaderboard } from "../services/progression-service.js";

export const data = new SlashCommandBuilder()
  .setName("leaderboard")
  .setDescription("Classement des joueurs du serveur.");

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur." });
    return;
  }
  await interaction.deferReply();
  const rows = await getLeaderboard(interaction.guildId);
  const text = rows.length
    ? rows.map((p, i) => `**${i + 1}.** ${p.characterName} — Niv. ${p.level} • Rang ${p.rank}`).join("\n")
    : "Aucun joueur enregistré pour le moment.";
  const embed = new EmbedBuilder().setColor(0xf1c40f).setTitle("CLASSEMENT // TOP 10").setDescription(text);
  await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
}
