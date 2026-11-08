import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { evolve } from "../services/awakening-service.js";
import { EVOLUTION_LEVEL, MONARCH_LEVEL } from "../data/classes.js";

export const data = new SlashCommandBuilder()
  .setName("evolve")
  .setDescription(`Fais évoluer ta classe (niveau ${EVOLUTION_LEVEL}, puis ${MONARCH_LEVEL} pour devenir Monarque). Définitif.`);

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply();
  try {
    const { player, from, to } = await evolve({ guildId: interaction.guildId, discordUserId: interaction.user.id });
    const embed = new EmbedBuilder().setColor(0xf1c40f).setTitle("ÉVOLUTION // CLASSE TRANSCENDÉE")
      .setDescription(`**${player.characterName}** : ${from.name} → **${to.name}**.\n${to.tier === 3 ? "Tu es un **Monarque** : ton pouvoir de Monarque est la compétence 6 de `/skills voir`." : "Une nouvelle compétence est disponible dans `/skills voir`."}`);
    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    const messages = {
      NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
      NOT_AWAKENED: "Tu n'es pas encore éveillé. Utilise `/awaken`.",
      ALREADY_EVOLVED: "Ta classe a atteint son rang final.",
      LEVEL_TOO_LOW: `Niveau ${error?.requiredLevel ?? EVOLUTION_LEVEL} requis pour évoluer.`
    };
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
