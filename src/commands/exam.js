import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { TOO_WOUNDED } from "../ui/messages.js";
import { startFight } from "../services/combat-service.js";
import { buildCombatView } from "../ui/combat-view.js";

export const data = new SlashCommandBuilder()
  .setName("exam")
  .setDescription("Passe l'examen de rang suivant (combat contre un examinateur).");

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const view = await startFight({ guildId: interaction.guildId, discordUserId: interaction.user.id, kind: "RANK_EXAM" });
    await interaction.editReply(buildCombatView(view));
  } catch (error) {
    const messages = {
      NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
      TOO_WOUNDED,
      ALREADY_IN_COMBAT: "Tu as déjà un combat en cours (il expire après 15 min d'inactivité).",
      NO_MORE_EXAMS: "Aucun examen disponible pour ton rang actuel pour le moment.",
      EXAM_LEVEL_TOO_LOW: `Niveau ${error.requiredLevel} requis pour l'examen du rang ${error.targetRank}.`
    };
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
