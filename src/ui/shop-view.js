import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, StringSelectMenuBuilder } from "discord.js";
import { allGear, bonusOf, describeBonus, RARITIES } from "../systems/gear.js";
import { shopPrice, MAX_PURCHASE } from "../systems/loot.js";
import { POTIONS, describeHeal } from "../data/items.js";
import { parseQty } from "../systems/menu.js";
import { SLOT_LABEL } from "../data/gear.js";

export const SHOP_SELECT_ID = "shop:buy"; // customIds: shop:buy:<qty>, shop:cat:<qty>, shop:qty:<category> (stateless: the page carries its own state)
export const SHOP_CATEGORY_ID = "shop:cat";
export { parseShopId, parseQty } from "../systems/menu.js";
export const SHOP_QTY_ID = "shop:qty";
export const SHOP_CATEGORIES = Object.freeze({ POTION: "Potions", WEAPON: SLOT_LABEL.WEAPON, ARMOR: SLOT_LABEL.ARMOR, ACCESSORY: SLOT_LABEL.ACCESSORY });
export const isShopCategory = (c) => Object.hasOwn(SHOP_CATEGORIES, c);

// One category per page: its description plus a category menu and a quantity menu and a menu to buy that many of one item.
export function buildShop(category, gold, qty = 1) {
  qty = parseQty(qty);
  if (!isShopCategory(category)) category = "POTION";
  const common = RARITIES.COMMON.label;
  const gear = allGear().filter((g) => g.slot === category).slice(0, 25); // a select menu holds 25 options
  const lines = category === "POTION"
    ? POTIONS.map((i) => `**${i.name}** — ${shopPrice(i.price)} or • ${describeHeal(i)}`)
    : gear.map((g) => `**${g.name}** [${common}] — ${shopPrice(g.price)} or • niv. ${g.requiredLevel}+\n_${g.description}_\n${describeBonus(bonusOf(g, "COMMON"))}`);
  const options = category === "POTION"
    ? POTIONS.map((i) => ({ label: `${i.name} — ${shopPrice(i.price)} or`, description: describeHeal(i), value: i.id }))
    : gear.map((g) => ({ label: `${g.name} [${common}] — ${shopPrice(g.price)} or`, description: `niv. ${g.requiredLevel}+ • ${describeBonus(bonusOf(g, "COMMON"))}`.slice(0, 100), value: g.id }));
  return {
    embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle(`BOUTIQUE // ${SHOP_CATEGORIES[category]}`).setDescription(lines.join("\n\n").slice(0, 4000))
      .setFooter({ text: `Ton or : ${gold} • choisis la quantité (1 à ${MAX_PURCHASE}) puis un objet • les pièces rares ou épiques viennent des boss` })],
    components: [
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`${SHOP_CATEGORY_ID}:${qty}`).setPlaceholder("Changer de catégorie…")
        .addOptions(Object.entries(SHOP_CATEGORIES).map(([value, label]) => ({ label, value, default: value === category })))),
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`${SHOP_QTY_ID}:${category}`).setPlaceholder(`Quantité par achat : ×${qty}`)
        .addOptions(Array.from({ length: MAX_PURCHASE }, (_, i) => ({ label: `×${i + 1}`, value: String(i + 1), default: i + 1 === qty })))),
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`${SHOP_SELECT_ID}:${qty}`).setPlaceholder(`Acheter ×${qty} : ${SHOP_CATEGORIES[category]}…`).addOptions(options)),
      new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("menu:home").setLabel("🏠 Menu").setStyle(ButtonStyle.Secondary))
    ]
  };
}
