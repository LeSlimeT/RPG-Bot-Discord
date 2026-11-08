import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { levelCost } from "../systems/awakening.js";
import { getSkillSheet, learnSkill } from "../services/awakening-service.js";
import { MAX_SKILL_LEVEL } from "../data/classes.js";

const TYPES = { active: "Active", passive: "Passive", ultimate: "Ultime", monarch: "Monarque" };

export const data = new SlashCommandBuilder()
  .setName("skills")
  .setDescription("Compétences de ta classe.")
  .addSubcommand((s) => s.setName("voir").setDescription("Affiche ton arbre de compétences."))
  .addSubcommand((s) => s.setName("apprendre").setDescription("Apprends ou améliore une compétence (chaque niveau coûte 1,5 fois plus).")
    .addIntegerOption((o) => o.setName("numero").setDescription("Numéro de la compétence (1 à 6).").setMinValue(1).setMaxValue(6).setRequired(true)));

export const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  NOT_AWAKENED: "Tu n'es pas encore éveillé. Utilise `/awaken`.",
  INVALID_SLOT: "Numéro de compétence invalide.",
  SKILL_MAXED: "Cette compétence est déjà au niveau maximum.",
  SKILL_LOCKED_LEVEL: "Ton niveau est trop bas pour cette compétence.",
  SKILL_LOCKED_PREREQ: "Apprends d'abord la compétence précédente.",
  SKILL_LOCKED_MONARCH: "Cette compétence est réservée au rang Monarque (`/evolve` au niveau 60).",
  SKILL_LOCKED_EVOLUTION: "Cette compétence nécessite l'évolution de ta classe (`/evolve`).",
  NO_SKILL_POINTS: "Tu n'as pas de point de compétence disponible pour cette compétence (tu gagnes 5 points tous les 2 niveaux ; chaque niveau d'une compétence coûte 1,5 fois plus que le précédent)."
};

// Why a skill cannot be learned yet (null when it can).
export function lockOf(s, { cls, current, player }) {
  return player.level < s.minLevel ? `🔒 niveau ${s.minLevel}`
    : s.evolvedOnly && cls.tier < 2 ? "🔒 évolution requise"
    : s.monarchOnly && cls.tier < 3 ? "🔒 rang Monarque requis"
    : s.requiresSkillId && !current[s.requiresSkillId] ? `🔒 requiert la compétence ${s.slot - 1}` : null;
}

export function skillsEmbed(sheet) {
  const { cls, tree, current, free } = sheet;
  const lines = tree.map((s) => {
    const lvl = current[s.id] ?? 0;
    const state = lvl ? `Niv. ${lvl}/${MAX_SKILL_LEVEL}` : lockOf(s, sheet) ?? "à apprendre";
    const cost = (lvl >= MAX_SKILL_LEVEL ? " • niveau max" : ` • prochain niveau : ${levelCost(s, lvl + 1)} pt`) + (s.type === "passive" ? "" : ` • ${s.manaCost} MP • recharge ${s.cooldown}`);
    return `**${s.slot}. ${s.name}** [${TYPES[s.type]}] — ${state}${cost}\n${s.description}`;
  });
  return new EmbedBuilder().setColor(0x6d5dfc).setTitle(`COMPÉTENCES // ${cls.name}`).setDescription(lines.join("\n\n")).setFooter({ text: `Points disponibles : ${free}` });
}

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const ids = { guildId: interaction.guildId, discordUserId: interaction.user.id };
  try {
    if (interaction.options.getSubcommand() === "apprendre") {
      const { skill, level, cost } = await learnSkill({ ...ids, slot: interaction.options.getInteger("numero", true) });
      await interaction.editReply({ content: `**${skill.name}** est maintenant au niveau ${level}/${MAX_SKILL_LEVEL} (−${cost} pt).` });
      return;
    }
    await interaction.editReply({ embeds: [skillsEmbed(await getSkillSheet(ids))] });
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
