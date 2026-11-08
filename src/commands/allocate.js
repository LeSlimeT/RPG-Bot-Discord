import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { allocatePoints } from "../services/progression-service.js";
import { STATS } from "../systems/progression.js";
import { statRole, classAdvice } from "../systems/stats-guide.js";
import { currentHpOf, currentMpOf } from "../systems/health.js";

export const data = new SlashCommandBuilder()
  .setName("allocate")
  .setDescription("Répartis tes points d'attributs.")
  .addStringOption((o) => o.setName("attribut").setDescription("Attribut à améliorer.").setRequired(true)
    .addChoices(...Object.entries(STATS).map(([value, name]) => ({ name, value }))))
  .addIntegerOption((o) => o.setName("points").setDescription("Nombre de points (1 par défaut).").setMinValue(1).setMaxValue(100));

const errors = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  NOT_ENOUGH_POINTS: "Tu n'as pas assez de points à répartir. Consulte `/profile`."
};

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const stat = interaction.options.getString("attribut", true);
  const amount = interaction.options.getInteger("points") ?? 1;
  try {
    const player = await allocatePoints({
      guildId: interaction.guildId, discordUserId: interaction.user.id, stat, amount
    });
    const embed = new EmbedBuilder().setColor(0x6d5dfc).setTitle("ATTRIBUTS MIS À JOUR")
      .setDescription(`+${amount} **${STATS[stat]}** → ${player[stat]}\n${statRole(stat, player.className)}\n${classAdvice(player.className)}`)
      .addFields({ name: "Points restants", value: String(player.unspentPoints), inline: true },
        { name: "HP", value: `${currentHpOf(player)} / ${player.maxHp}`, inline: true },
        { name: "MP", value: `${currentMpOf(player)} / ${player.maxMp}`, inline: true });
    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    if (errors[error?.code]) { await interaction.editReply({ content: errors[error.code] }); return; }
    throw error;
  }
}
