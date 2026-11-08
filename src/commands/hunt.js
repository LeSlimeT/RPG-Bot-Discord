import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { TOO_WOUNDED } from "../ui/messages.js";
import { startFight } from "../services/combat-service.js";
import { buildCombatView } from "../ui/combat-view.js";
import { huntMonsters } from "../data/monsters.js";

export const data = new SlashCommandBuilder()
  .setName("hunt")
  .setDescription("Affronte un monstre en combat au tour par tour.")
  .addStringOption((o) => o.setName("monstre").setDescription("Monstre à affronter.").setRequired(true)
    .setAutocomplete(true)); // the list includes monsters created by administrators, so it cannot be a fixed set of choices

export async function autocomplete(interaction) {
  const typed = interaction.options.getFocused().toLowerCase();
  await interaction.respond(huntMonsters().filter((m) => m.name.toLowerCase().includes(typed)).slice(0, 25).map((m) => ({ name: `${m.name} (niv. ${m.level})`, value: m.id })));
}

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const view = await startFight({
      guildId: interaction.guildId, discordUserId: interaction.user.id,
      kind: "HUNT", monsterId: interaction.options.getString("monstre", true)
    });
    await interaction.editReply(buildCombatView(view));
  } catch (error) {
    const messages = {
      NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
      ALREADY_IN_COMBAT: "Tu as déjà un combat en cours (il expire après 15 min d'inactivité).",
      TOO_WOUNDED,
      INVALID_MONSTER: "Monstre inconnu."
    };
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
