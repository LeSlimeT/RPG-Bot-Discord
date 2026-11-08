import { SlashCommandBuilder } from "discord.js";
import { adminPrelude } from "../services/admin-permissions.js";
import { homeView } from "../ui/panel-view.js";

export const data = new SlashCommandBuilder().setName("panel").setDescription("Panneau d'administration : joueurs, contenu, réglages, événements (Administrateur RPG).");

export async function execute(interaction) {
  if (!await adminPrelude(interaction)) return;
  await interaction.editReply(homeView());
}
