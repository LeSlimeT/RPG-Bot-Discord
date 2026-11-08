import { MessageFlags } from "discord.js";
import { buyItem } from "../services/economy-service.js";
import { buyGear } from "../services/gear-service.js";
import { isInRun } from "../services/combat-service.js";
import { getPlayerProfile } from "../services/player-service.js";
import { getItem } from "../data/items.js";
import { getGear } from "../data/gear.js";
import { getInventory } from "../services/economy-service.js";
import { buildShop, isShopCategory, parseShopId, parseQty, SHOP_SELECT_ID, SHOP_CATEGORY_ID } from "../ui/shop-view.js";

export { SHOP_SELECT_ID, SHOP_CATEGORY_ID };
const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  NOT_ENOUGH_GOLD: "Tu n'as pas assez d'or.",
  INVALID_ITEM: "Objet inconnu."
};

// The selected value comes from the client, so it is re-checked against the catalogues. The quantity (1 to MAX_PURCHASE) rides in the customId and is re-validated.
export async function handleShopSelect(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const ids = { guildId: interaction.guildId, discordUserId: interaction.user.id };
  const id = interaction.values[0];
  const qty = parseQty(parseShopId(interaction.customId)?.arg);
  try {
    const player = interaction.inGuild() ? await getPlayerProfile(ids) : null;
    if (!player) { await interaction.editReply({ content: messages.NO_PLAYER }); return; }
    if (await isInRun(player.id)) { await interaction.editReply({ content: "⚔️ Tu es dans un donjon ou dans la Tour : tu ne peux pas acheter maintenant." }); return; }
    if (getItem(id)?.type === "POTION") {
      const r = await buyItem({ ...ids, itemId: id, quantity: qty });
      await interaction.editReply({ content: `Achat : **${r.item.name}** ×${r.quantity} pour ${r.cost} or. Il te reste **${r.gold}** or.` });
    } else if (getGear(id)) {
      const r = await buyGear({ ...ids, gearId: id, quantity: qty });
      await interaction.editReply({ content: `Achat : **${r.def.name}** [Commun] ×${r.quantity} pour ${r.cost} or. Il te reste **${r.gold}** or. Équipe-en une avec \`/gear equiper\`.` });
    } else {
      await interaction.editReply({ content: messages.INVALID_ITEM });
    }
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}

// Switching category edits the shop message in place; the value is re-checked and the gold is read fresh.
export async function handleShopCategory(interaction) {
  const category = interaction.values[0];
  if (!isShopCategory(category)) { await interaction.deferUpdate(); return; }
  const { gold } = await getInventory({ guildId: interaction.guildId, discordUserId: interaction.user.id });
  await interaction.update(buildShop(category, gold, parseQty(parseShopId(interaction.customId)?.arg)));
}

// Changing the quantity keeps the category (carried by the customId) and re-renders the page.
export async function handleShopQty(interaction) {
  const category = parseShopId(interaction.customId)?.arg;
  if (!isShopCategory(category)) { await interaction.deferUpdate(); return; }
  const { gold } = await getInventory({ guildId: interaction.guildId, discordUserId: interaction.user.id });
  await interaction.update(buildShop(category, gold, parseQty(interaction.values[0])));
}
