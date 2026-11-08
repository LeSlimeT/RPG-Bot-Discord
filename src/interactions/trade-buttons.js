import { MessageFlags } from "discord.js";
import { parseTradeId, getOffer, takeOffer } from "../systems/trade.js";
import { settleTrade } from "../services/trade-service.js";

const messages = {
  NO_PLAYER: "Les deux joueurs doivent avoir un personnage.",
  IN_RUN: "⚔️ L'un des joueurs est dans un donjon ou dans la Tour : l'offre est annulée.",
  NOT_ENOUGH_GOLD: "L'acheteur n'a pas assez d'or : offre annulée.",
  GOODS_GONE: "Le vendeur n'a plus cet objet : offre annulée."
};

export async function handleTradeButton(interaction) {
  const parsed = parseTradeId(interaction.customId);
  if (!parsed || !interaction.inGuild()) { await interaction.reply({ content: "Action invalide.", flags: MessageFlags.Ephemeral }); return; }
  const offer = getOffer(parsed.id);
  if (!offer || offer.guildId !== interaction.guildId) {
    await interaction.update({ content: "Cette offre a expiré ou n'existe plus.", components: [] });
    return;
  }
  const userId = interaction.user.id;
  // The buyer answers; the seller can only withdraw (decline).
  if (userId !== offer.buyerId && !(parsed.action === "decline" && userId === offer.sellerId)) {
    await interaction.reply({ content: "Cette offre ne t'est pas destinée.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (!takeOffer(offer.id)) { await interaction.update({ content: "Cette offre a expiré ou n'existe plus.", components: [] }); return; }
  if (parsed.action === "decline") { await interaction.update({ content: `Offre **${offer.label}** refusée ou retirée.`, components: [] }); return; }
  try {
    await settleTrade(offer);
    await interaction.update({ content: `✅ Échange conclu : **${offer.label}** ${offer.price ? `contre ${offer.price} or` : "offert"}.`, components: [] });
  } catch (error) {
    if (messages[error?.code]) { await interaction.update({ content: messages[error.code], components: [] }); return; }
    throw error;
  }
}
