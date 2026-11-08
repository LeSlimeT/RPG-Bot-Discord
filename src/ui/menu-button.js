import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";

// Shown when a fight, run or lobby ends, so the player can go back to /menu with one click.
export const menuRow = () => [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("menu:home").setLabel("🏠 Menu").setStyle(ButtonStyle.Secondary))];
