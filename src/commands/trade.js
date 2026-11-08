import { SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";
import { prepareOffer, tradableOf } from "../services/trade-service.js";
import { openOffer, tradeId, MAX_TRADE_PRICE, MAX_TRADE_QTY, TRADE_TTL_MS } from "../systems/trade.js";

export const data = new SlashCommandBuilder()
  .setName("trade")
  .setDescription("Propose un échange à un autre joueur.")
  .addSubcommand((s) => s.setName("offrir").setDescription("Offre un objet ou une pièce d'équipement non équipée, gratuitement ou contre de l'or.")
    .addUserOption((o) => o.setName("joueur").setDescription("Le joueur qui reçoit l'offre.").setRequired(true))
    .addStringOption((o) => o.setName("objet").setDescription("Ce que tu offres.").setRequired(true).setAutocomplete(true))
    .addIntegerOption((o) => o.setName("prix").setDescription("Prix en or (0 = don).").setMinValue(0).setMaxValue(MAX_TRADE_PRICE))
    .addIntegerOption((o) => o.setName("quantite").setDescription("Quantité (objets seulement, 1 par défaut).").setMinValue(1).setMaxValue(MAX_TRADE_QTY)));

export async function autocomplete(interaction) {
  if (!interaction.inGuild()) { await interaction.respond([]); return; }
  const typed = interaction.options.getFocused().toLowerCase();
  const list = await tradableOf({ guildId: interaction.guildId, discordUserId: interaction.user.id });
  await interaction.respond(list.filter((o) => o.name.toLowerCase().includes(typed)).slice(0, 25));
}

const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  NO_SUCH_OBJECT: "Tu ne possèdes pas cet objet (en quantité suffisante, ou la pièce est équipée).",
  SELF_TRADE: "Tu ne peux pas échanger avec toi-même.",
  INVALID_PRICE: "Prix invalide.",
  INVALID_QUANTITY: "Quantité invalide (une pièce d'équipement s'échange à l'unité)."
};

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  const buyer = interaction.options.getUser("joueur", true);
  if (buyer.bot) { await interaction.reply({ content: "Tu ne peux pas échanger avec un bot.", flags: MessageFlags.Ephemeral }); return; }
  try {
    const qty = interaction.options.getInteger("quantite") ?? 1;
    const price = interaction.options.getInteger("prix") ?? 0;
    const goods = await prepareOffer({ guildId: interaction.guildId, sellerId: interaction.user.id, ref: interaction.options.getString("objet", true), qty });
    const offer = openOffer({ guildId: interaction.guildId, sellerId: interaction.user.id, buyerId: buyer.id, qty, price, ...goods });
    await interaction.reply({
      content: `<@${buyer.id}>, <@${interaction.user.id}> t'offre **${offer.label}** ${price ? `pour **${price}** or` : "gratuitement"}. Offre valable ${TRADE_TTL_MS / 60000} minutes.`,
      allowedMentions: { users: [buyer.id] },
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(tradeId(offer.id, "accept")).setLabel("Accepter").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(tradeId(offer.id, "decline")).setLabel("Refuser").setStyle(ButtonStyle.Danger))]
    });
  } catch (error) {
    if (messages[error?.code]) { await interaction.reply({ content: messages[error.code], flags: MessageFlags.Ephemeral }); return; }
    throw error;
  }
}
