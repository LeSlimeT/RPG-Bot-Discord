import { Events, MessageFlags } from "discord.js";
import { createLimiter } from "../systems/rate-limit.js";
import { logger } from "../services/logger.js";
import { handleCombatButton } from "../interactions/combat-buttons.js";
import { handleLobbyButton } from "../interactions/lobby-buttons.js";
import { handleDuelButton } from "../interactions/duel-buttons.js";
import { handleMenu } from "../interactions/menu.js";
import { handlePanel } from "../interactions/panel.js";
import { handleTradeButton } from "../interactions/trade-buttons.js";
import { handleShopSelect, handleShopCategory, handleShopQty } from "../interactions/shop-select.js";
import { parseShopId } from "../ui/shop-view.js";
import { isInRun } from "../services/combat-service.js";
import { getPlayerProfile } from "../services/player-service.js";

// Everything except these needs a character; /admin keeps its own permission check.
const OPEN_COMMANDS = new Set(["register", "admin", "admin-joueur", "admin-monstre", "admin-equipement", "admin-donjon", "admin-reglages", "panel"]);

export const name = Events.InteractionCreate;
const limiter = createLimiter();

export async function execute(interaction, client) {
  if (interaction.isAutocomplete()) {
    try { await client.commands.get(interaction.commandName)?.autocomplete?.(interaction); }
    catch (error) {
      logger.error("Autocomplete failed", { command: interaction.commandName, error: error instanceof Error ? error.stack : String(error) });
      await interaction.respond([]).catch(() => {});
    }
    return;
  }
  const rate = limiter(interaction.user.id);
  if (!rate.ok) {
    await interaction.reply({ content: `⏳ Ralentis un peu : réessaie dans ${Math.ceil(rate.retryAfterMs / 1000)} s.`, flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }
  let run, label;
  if (interaction.isChatInputCommand()) {
    const command = client.commands.get(interaction.commandName);
    if (!command) {
      await interaction.reply({
        content: "SYSTEM ERROR: Cette commande n'est pas disponible.",
        flags: MessageFlags.Ephemeral
      }).catch(() => {});
      return;
    }
    label = interaction.commandName;
    run = async () => {
      if (!OPEN_COMMANDS.has(interaction.commandName)) {
        const player = interaction.inGuild() ? await getPlayerProfile({ guildId: interaction.guildId, discordUserId: interaction.user.id }) : null;
        if (!player) {
          await interaction.reply({ content: "⚠️ Tu n'es pas éveillé. Utilise d'abord `/register` pour créer ton personnage.", flags: MessageFlags.Ephemeral });
          return;
        }
        const resumes = (interaction.commandName === "tower" && interaction.options.getSubcommand() === "monter")
          || (interaction.commandName === "dungeon" && interaction.options.getSubcommand() === "entrer"); // these resume the current run
        if (!resumes && await isInRun(player.id)) {
          await interaction.reply({ content: "⚔️ Tu es dans un donjon ou dans la Tour : termine-le ou clique sur « Quitter » avant d'utiliser une commande.", flags: MessageFlags.Ephemeral });
          return;
        }
      }
      return command.execute(interaction, client);
    };
  } else if (interaction.isButton() && interaction.customId.startsWith("combat:")) {
    label = "combat-button";
    run = () => handleCombatButton(interaction);
  } else if (interaction.isButton() && interaction.customId.startsWith("lobby:")) {
    label = "lobby-button";
    run = () => handleLobbyButton(interaction);
  } else if ((interaction.isButton() || interaction.isStringSelectMenu() || interaction.isUserSelectMenu() || interaction.isModalSubmit()) && interaction.customId.startsWith("panel:")) {
    label = "panel";
    run = () => handlePanel(interaction);
  } else if ((interaction.isButton() || interaction.isStringSelectMenu()) && interaction.customId.startsWith("menu:")) {
    label = "menu";
    run = () => handleMenu(interaction);
  } else if (interaction.isButton() && interaction.customId.startsWith("duel:")) {
    label = "duel-button";
    run = () => handleDuelButton(interaction);
  } else if (interaction.isButton() && interaction.customId.startsWith("trade:")) {
    label = "trade-button";
    run = () => handleTradeButton(interaction);
  } else if (interaction.isStringSelectMenu() && parseShopId(interaction.customId)?.kind === "buy") {
    label = "shop-select";
    run = () => handleShopSelect(interaction);
  } else if (interaction.isStringSelectMenu() && parseShopId(interaction.customId)?.kind === "cat") {
    label = "shop-category";
    run = () => handleShopCategory(interaction);
  } else if (interaction.isStringSelectMenu() && parseShopId(interaction.customId)?.kind === "qty") {
    label = "shop-qty";
    run = () => handleShopQty(interaction);
  } else {
    return;
  }

  try {
    await run();
  } catch (error) {
    logger.error("Command execution failed", {
      command: label,
      userId: interaction.user?.id,
      guildId: interaction.guildId,
      error: error instanceof Error ? error.stack : String(error)
    });

    const payload = {
      content: "Une erreur SYSTEM inattendue est survenue. Réessaie plus tard.",
      flags: MessageFlags.Ephemeral
    };
    // A button was already acknowledged with deferUpdate: keep the combat message, report via follow-up.
    if (interaction.isButton() || interaction.replied) {
      await interaction.followUp(payload).catch(() => {});
    } else if (interaction.deferred) {
      await interaction.editReply(payload).catch(() => {});
    } else {
      await interaction.reply(payload).catch(() => {});
    }
  }
}
