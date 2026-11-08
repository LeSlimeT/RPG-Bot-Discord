import { SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";
import { openChallenge, duelId, DUEL_TTL_MS } from "../systems/duel.js";

export const data = new SlashCommandBuilder()
  .setName("duel")
  .setDescription("Duel amical contre un autre joueur (résolu automatiquement, sans perte).")
  .addSubcommand((s) => s.setName("defier").setDescription("Défie un joueur.")
    .addUserOption((o) => o.setName("joueur").setDescription("Le joueur défié.").setRequired(true)));

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  const target = interaction.options.getUser("joueur", true);
  if (target.bot || target.id === interaction.user.id) {
    await interaction.reply({ content: "Choisis un autre joueur.", flags: MessageFlags.Ephemeral });
    return;
  }
  const c = openChallenge({ guildId: interaction.guildId, challengerId: interaction.user.id, targetId: target.id });
  await interaction.reply({
    content: `<@${target.id}>, <@${interaction.user.id}> te défie en duel amical ! Aucun PV ni objet n'est perdu. Valable ${DUEL_TTL_MS / 60000} minutes.`,
    allowedMentions: { users: [target.id] },
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(duelId(c.id, "accept")).setLabel("Accepter").setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(duelId(c.id, "decline")).setLabel("Refuser").setStyle(ButtonStyle.Danger))]
  });
}
