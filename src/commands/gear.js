import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { listGear, equipGear, unequipGear, upgradeGear, sellGear, MAX_UPGRADE } from "../services/gear-service.js";
import { SLOTS, SLOT_LABEL } from "../data/gear.js";
import { bonusOf, describeBonus, pieceLabel, upgradeCost, upgradeChance, sellValue } from "../systems/gear.js";

const shown = (lines) => (lines.length ? lines.join(" • ") : "aucun bonus d'équipement");
const piece = (o) => o.setName("piece").setDescription("Pièce d'équipement (seulement les tiennes).").setRequired(true).setAutocomplete(true);
export const data = new SlashCommandBuilder()
  .setName("gear")
  .setDescription("Ton équipement.")
  .addSubcommand((s) => s.setName("voir").setDescription("Affiche ton équipement."))
  .addSubcommand((s) => s.setName("equiper").setDescription("Équipe une pièce (remplace celle du même emplacement).").addStringOption(piece))
  .addSubcommand((s) => s.setName("retirer").setDescription("Retire la pièce d'un emplacement.")
    .addStringOption((o) => o.setName("emplacement").setDescription("Emplacement à vider.").setRequired(true)
      .addChoices(...SLOTS.map((v) => ({ name: SLOT_LABEL[v], value: v })))))
  .addSubcommand((s) => s.setName("ameliorer").setDescription(`Améliore une pièce avec de l'or (jusqu'à +${MAX_UPGRADE}, coût ×3 et chance de réussite décroissante).`).addStringOption(piece)
    .addBooleanOption((o) => o.setName("cristal").setDescription("Brûle un Cristal de renfort : +15 % de réussite.")))
  .addSubcommand((s) => s.setName("vendre").setDescription("Vends une pièce non équipée.").addStringOption(piece));

const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  NO_CRYSTAL: "Tu n'as pas de Cristal de renfort.",
  NO_SUCH_PIECE: "Cette pièce n'existe pas dans ton inventaire.",
  ALREADY_EQUIPPED: "Cette pièce est déjà équipée.",
  PIECE_EQUIPPED: "Retire d'abord cette pièce (`/gear retirer`) avant de la vendre.",
  SLOT_EMPTY: "Aucune pièce n'est équipée à cet emplacement.",
  MAX_UPGRADE: `Cette pièce est déjà au maximum (+${MAX_UPGRADE}).`,
  NOT_ENOUGH_GOLD: "Tu n'as pas assez d'or.",
  STALE_PIECE: "Cette pièce vient de changer, réessaie.",
  INVALID_SLOT: "Emplacement inconnu."
};

// Only the player's own pieces are offered, filtered by what the chosen action accepts.
export async function autocomplete(interaction) {
  if (!interaction.inGuild()) { await interaction.respond([]); return; }
  const { pieces } = await listGear({ guildId: interaction.guildId, discordUserId: interaction.user.id });
  const action = interaction.options.getSubcommand();
  const typed = interaction.options.getFocused().toLowerCase();
  const ok = (p) => action === "equiper" ? !p.slot : action === "vendre" ? !p.slot : action === "ameliorer" ? p.upgrade < MAX_UPGRADE : true;
  await interaction.respond(pieces.filter(ok).map((p) => ({ name: `${pieceLabel(p.def, p.rarity, p.upgrade)}${p.slot ? " (équipé)" : ""}`, value: p.id }))
    .filter((c) => c.name.toLowerCase().includes(typed)).slice(0, 25));
}

export function gearEmbed({ gold, pieces, attackLabel }) {
  const text = pieces.length ? pieces.map((p) => {
    const next = p.upgrade < MAX_UPGRADE ? ` • amélioration : ${upgradeCost(p.def, p.upgrade)} or (${Math.round(upgradeChance(p.upgrade) * 100)} %)` : " • niveau max";
    return `${p.slot ? "✅" : "▫️"} **${pieceLabel(p.def, p.rarity, p.upgrade)}** — ${SLOT_LABEL[p.def.slot]}, niv. ${p.def.requiredLevel}+\n${describeBonus(bonusOf(p.def, p.rarity, p.upgrade), attackLabel)}${next} • vente : ${sellValue(p.def, p.rarity)} or`;
  }).join("\n\n").slice(0, 4000) : "Aucune pièce. Achètes-en dans la boutique ou trouve-en sur les boss.";
  return new EmbedBuilder().setColor(0x95a5a6).setTitle("ÉQUIPEMENT // SYSTEM").setDescription(text).setFooter({ text: `Ton or : ${gold} • ✅ = équipé` });
}

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const ids = { guildId: interaction.guildId, discordUserId: interaction.user.id };
  try {
    const sub = interaction.options.getSubcommand();
    if (sub === "equiper") {
      const r = await equipGear({ ...ids, pieceId: interaction.options.getString("piece", true) });
      await interaction.editReply({ content: `Équipé : **${pieceLabel(r.def, r.rarity, r.upgrade)}**\n_${r.def.description}_\n${describeBonus(bonusOf(r.def, r.rarity, r.upgrade), r.attackLabel)}\n\n**Tes attributs :** ${shown(r.attributes)}` });
    } else if (sub === "retirer") {
      const r = await unequipGear({ ...ids, slot: interaction.options.getString("emplacement", true) });
      await interaction.editReply({ content: `Pièce retirée.\n**Tes attributs :** ${shown(r.attributes)}` });
    } else if (sub === "ameliorer") {
      const r = await upgradeGear({ ...ids, pieceId: interaction.options.getString("piece", true), useCrystal: interaction.options.getBoolean("cristal") ?? false });
      const head = r.success ? "✅ Amélioration réussie" : "❌ Échec : la pièce ne change pas";
      await interaction.editReply({ content: `${head}\n**${pieceLabel(r.def, r.rarity, r.upgrade)}** : ${describeBonus(r.bonus, r.attackLabel)} (−${r.cost} or, il te reste ${r.gold}).\n**Tes attributs :** ${shown(r.attributes)}` });
    } else if (sub === "vendre") {
      const r = await sellGear({ ...ids, pieceId: interaction.options.getString("piece", true) });
      await interaction.editReply({ content: `Vendu : **${pieceLabel(r.def, r.rarity)}** pour ${r.gold} or.` });
    } else {
      await interaction.editReply({ embeds: [gearEmbed(await listGear(ids))] });
    }
  } catch (error) {
    if (error?.code === "GEAR_LEVEL_TOO_LOW") { await interaction.editReply({ content: `Niveau ${error.requiredLevel} requis pour équiper cette pièce.` }); return; }
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
