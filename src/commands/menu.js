import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { getPlayerProfile } from "../services/player-service.js";
import { homeView } from "../ui/menu-view.js";

export const data = new SlashCommandBuilder().setName("menu").setDescription("Ton panneau de jeu : boutique, équipement, quêtes, Tour, donjons, chasse.");

export async function execute(interaction) {
  if (!interaction.inGuild()) { await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral }); return; }
  const player = await getPlayerProfile({ guildId: interaction.guildId, discordUserId: interaction.user.id });
  await interaction.reply({ ...homeView(player), flags: MessageFlags.Ephemeral });
}
