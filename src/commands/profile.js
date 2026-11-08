import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { getPlayerProfile } from "../services/player-service.js";
import { xpToNextLevel, MAX_LEVEL } from "../systems/progression.js";
import { currentHpOf, currentMpOf } from "../systems/health.js";
import { getClassName, getClass } from "../data/classes.js";
import { listGear } from "../services/gear-service.js";
import { gearBonus, attributeBonuses } from "../systems/gear.js";
import { ATTACK_STAT } from "../systems/combat.js";
import { statGuide, classAdvice } from "../systems/stats-guide.js";
import { getTalent, describeTalent, talentFactor } from "../data/talents.js";

export const data = new SlashCommandBuilder().setName("profile").setDescription("Consulte la fiche d'un joueur.")
  .addUserOption((option) => option.setName("joueur").setDescription("Joueur à consulter (par défaut : toi-même).").setRequired(false));

// Equipment bonuses of the equipped pieces, by attribute.
export async function equipmentBonus(ids, player) {
  const { pieces } = await listGear(ids);
  return attributeBonuses(gearBonus(pieces.filter((p) => p.slot)), ATTACK_STAT[getClass(player.className)?.baseId] ?? "strength");
}

// Attribute as used in combat: (base + equipment) changed by the talent. The detail is shown only when something modifies it.
const attrText = (player, gb, k) => {
  const f = talentFactor(player.talentId, k), total = Math.max(1, Math.round((player[k] + gb[k]) * f));
  const parts = [gb[k] && `équip. +${gb[k]}`, f !== 1 && `talent ${f > 1 ? "+" : "−"}${Math.round(Math.abs(f - 1) * 100)} %`].filter(Boolean);
  return `${total}${parts.length ? ` (base ${player[k]}, ${parts.join(", ")})` : ""}`;
};

export function profileEmbed(player, gb, avatarUrl = null) {
  const talent = getTalent(player.talentId);
  const embed = new EmbedBuilder().setColor(0x6d5dfc).setTitle(`FICHE JOUEUR // ${player.characterName}`).addFields(
    { name: "Rang", value: player.rank, inline: true }, { name: "Niveau", value: String(player.level), inline: true },
    { name: "Expérience", value: player.level >= MAX_LEVEL ? "MAX" : `${player.experience} / ${xpToNextLevel(player.level)}`, inline: true },
    { name: "❤️ HP", value: `${currentHpOf(player)} / ${player.maxHp}`, inline: true }, { name: "💧 MP", value: `${currentMpOf(player)} / ${player.maxMp}`, inline: true },
    { name: "Classe", value: getClassName(player.className), inline: true },
    { name: "Force", value: attrText(player, gb, "strength"), inline: true }, { name: "Agilité", value: attrText(player, gb, "agility"), inline: true },
    { name: "Intelligence", value: attrText(player, gb, "intelligence"), inline: true }, { name: "Vitalité", value: attrText(player, gb, "vitality"), inline: true },
    { name: "Perception", value: attrText(player, gb, "perception"), inline: true }, { name: "Points à répartir", value: String(player.unspentPoints), inline: true },
    { name: "💰 Or", value: String(player.gold), inline: true },
    ...(talent ? [{ name: `🎲 Talent : ${talent.name}`, value: `${talent.lore}\nEffets : ${describeTalent(talent)}` }] : []),
    { name: "À quoi servent les attributs", value: statGuide(player.className) }, { name: "Conseil pour ta classe", value: classAdvice(player.className) }
  ).setFooter({ text: `Inscrit le ${player.createdAt.toLocaleDateString("fr-FR")}` });
  return avatarUrl ? embed.setThumbnail(avatarUrl) : embed;
}

export async function execute(interaction) {
  if (!interaction.inGuild()) { await interaction.reply({ content: "Les profils sont disponibles uniquement sur un serveur.", flags: MessageFlags.Ephemeral }); return; }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const target = interaction.options.getUser("joueur") ?? interaction.user;
  const ids = { guildId: interaction.guildId, discordUserId: target.id };
  const player = await getPlayerProfile(ids);
  if (!player) {
    await interaction.editReply({ content: target.id === interaction.user.id ? "Tu n'as pas encore de personnage. Utilise `/register` pour t'éveiller." : `**${target.username}** n'a pas encore de personnage sur ce serveur.` });
    return;
  }
  await interaction.editReply({ embeds: [profileEmbed(player, await equipmentBonus(ids, player), target.displayAvatarURL({ size: 256 }))] });
}
