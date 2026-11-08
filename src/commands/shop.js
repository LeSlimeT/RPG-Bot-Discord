import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { buildShop } from "../ui/shop-view.js";
import { buyItem, getInventory } from "../services/economy-service.js";
import { buyGear } from "../services/gear-service.js";
import { allGear } from "../systems/gear.js";
import { POTIONS } from "../data/items.js";
import { MAX_PURCHASE } from "../systems/loot.js";

export const data = new SlashCommandBuilder()
  .setName("shop")
  .setDescription("La boutique du SYSTEM.")
  .addSubcommand((s) => s.setName("liste").setDescription("Affiche les objets en vente."))
  .addSubcommand((s) => s.setName("equipement").setDescription("Achète une pièce d'équipement (qualité commune).")
    .addStringOption((o) => o.setName("piece").setDescription("Pièce à acheter.").setRequired(true)
      .addChoices(...allGear().map((g) => ({ name: `${g.name} [Commun]`, value: g.id }))))
    .addIntegerOption((o) => o.setName("quantite").setDescription(`Quantité (1 à ${MAX_PURCHASE}, 1 par défaut).`).setMinValue(1).setMaxValue(MAX_PURCHASE)))
  .addSubcommand((s) => s.setName("acheter").setDescription("Achète un objet avec ton or.")
    .addStringOption((o) => o.setName("objet").setDescription("Objet à acheter.").setRequired(true)
      .addChoices(...POTIONS.map((i) => ({ name: `${i.name}`, value: i.id }))))
    .addIntegerOption((o) => o.setName("quantite").setDescription(`Quantité (1 à ${MAX_PURCHASE}, 1 par défaut).`).setMinValue(1).setMaxValue(MAX_PURCHASE)));

const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  NOT_ENOUGH_GOLD: "Tu n'as pas assez d'or.",
  INVALID_ITEM: "Objet inconnu.",
  INVALID_QUANTITY: "Quantité invalide."
};

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const ids = { guildId: interaction.guildId, discordUserId: interaction.user.id };
  try {
    if (interaction.options.getSubcommand() === "acheter") {
      const r = await buyItem({ ...ids, itemId: interaction.options.getString("objet", true), quantity: interaction.options.getInteger("quantite") ?? 1 });
      await interaction.editReply({ content: `Achat : **${r.item.name}** ×${r.quantity} pour ${r.cost} or. Il te reste **${r.gold}** or.` });
      return;
    }
    if (interaction.options.getSubcommand() === "equipement") {
      const r = await buyGear({ ...ids, gearId: interaction.options.getString("piece", true), quantity: interaction.options.getInteger("quantite") ?? 1 });
      await interaction.editReply({ content: `Achat : **${r.def.name}** [Commun] ×${r.quantity} pour ${r.cost} or. Il te reste **${r.gold}** or. Équipe-la avec \`/gear equiper\`.` });
      return;
    }
    const { gold } = await getInventory(ids);
    await interaction.editReply(buildShop("POTION", gold));
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
