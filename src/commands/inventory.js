import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { getInventory, usePotion } from "../services/economy-service.js";
import { describeItem } from "../data/items.js";

export const data = new SlashCommandBuilder()
  .setName("inventory")
  .setDescription("Ton or et tes objets.")
  .addSubcommand((s) => s.setName("voir").setDescription("Affiche ton or et tes objets."))
  .addSubcommand((s) => s.setName("utiliser").setDescription("Bois une potion pour récupérer des PV.")
    .addStringOption((o) => o.setName("potion").setDescription("Potion à boire (seulement celles que tu possèdes).").setRequired(true).setAutocomplete(true)));

// Only what the player owns is offered; usePotion re-checks the stock anyway.
export async function autocomplete(interaction) {
  if (!interaction.inGuild()) { await interaction.respond([]); return; }
  const { items } = await getInventory({ guildId: interaction.guildId, discordUserId: interaction.user.id });
  const typed = interaction.options.getFocused().toLowerCase();
  await interaction.respond(items.filter(({ item }) => item.type === "POTION" && item.name.toLowerCase().includes(typed))
    .map(({ item, qty }) => ({ name: `${item.name} ×${qty} (${describeItem(item)})`, value: item.id })));
}

const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  NO_POTION: "Tu n'as pas cette potion.",
  HP_FULL: "Tes PV sont déjà au maximum.",
  INVALID_ITEM: "Objet inconnu."
};

export function inventoryEmbed({ gold, items }) {
  const text = items.length ? items.map(({ item, qty }) => `${item.name} ×${qty} — ${describeItem(item)}`).join("\n") : "Aucun objet.";
  return new EmbedBuilder().setColor(0xf1c40f).setTitle("INVENTAIRE // SYSTEM")
    .addFields({ name: "💰 Or", value: String(gold) }, { name: "🧪 Objets", value: text })
    .setFooter({ text: "En combat, un bouton 🧪 apparaît pour chaque potion que tu possèdes." });
}

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const ids = { guildId: interaction.guildId, discordUserId: interaction.user.id };
  try {
    if (interaction.options.getSubcommand() === "utiliser") {
      const r = await usePotion({ ...ids, itemId: interaction.options.getString("potion", true) });
      await interaction.editReply({ content: `🧪 ${r.item.name} : tes PV remontent à **${r.hp} / ${r.maxHp}**.` });
      return;
    }
    await interaction.editReply({ embeds: [inventoryEmbed(await getInventory(ids))] });
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
