import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { BOT_NAME, ADMIN_LEVEL_LABELS } from "../config/constants.js";
import { getAdminLevel, hasAdminLevel } from "../services/admin-permissions.js";
import { ensureGuild } from "../services/database.js";
import { writeAuditLog } from "../services/audit-log.js";
import { grantXp } from "../services/progression-service.js";
import { startEvent } from "../services/world-event-service.js";
import { cancelWorldEvent } from "../services/content-service.js";
import { MIN_EVENT_HP, MAX_EVENT_HP, MIN_EVENT_MINUTES, MAX_EVENT_MINUTES } from "../systems/world-event.js";

export const data = new SlashCommandBuilder()
  .setName("admin")
  .setDescription("Outils de contrôle et d'administration de SYSTEM.")
  .addSubcommand((sub) =>
    sub.setName("status").setDescription("Affiche ton niveau d'administration SYSTEM.")
  )
  .addSubcommand((sub) =>
    sub.setName("xp").setDescription("Donne de l'XP à un joueur (Administrateur RPG).")
      .addUserOption((o) => o.setName("joueur").setDescription("Joueur ciblé.").setRequired(true))
      .addIntegerOption((o) => o.setName("montant").setDescription("XP à donner.").setMinValue(1).setMaxValue(1000000).setRequired(true))
  )
  .addSubcommand((sub) =>
    sub.setName("evenement").setDescription("Lance un boss mondial (Administrateur RPG).")
      .addStringOption((o) => o.setName("nom").setDescription("Nom du boss.").setMinLength(2).setMaxLength(40).setRequired(true))
      .addIntegerOption((o) => o.setName("pv").setDescription("PV du boss.").setMinValue(MIN_EVENT_HP).setMaxValue(MAX_EVENT_HP).setRequired(true))
      .addIntegerOption((o) => o.setName("minutes").setDescription("Durée en minutes.").setMinValue(MIN_EVENT_MINUTES).setMaxValue(MAX_EVENT_MINUTES).setRequired(true))
  )
  .addSubcommand((sub) =>
    sub.setName("evenement-annuler").setDescription("Annule le boss mondial en cours, sans récompense (Administrateur RPG).")
  );

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Cette commande doit être utilisée sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await ensureGuild(interaction.guild);
  const level = await getAdminLevel(interaction.member, interaction.guildId);

  if (interaction.options.getSubcommand() === "xp") {
    if (!hasAdminLevel(level, "RPG_ADMIN")) {
      await interaction.editReply({ content: "Accès refusé : Administrateur RPG requis." });
      return;
    }
    const target = interaction.options.getUser("joueur", true);
    const amount = interaction.options.getInteger("montant", true);
    const result = await grantXp({ guildId: interaction.guildId, discordUserId: target.id, amount });
    if (!result) {
      await interaction.editReply({ content: `**${target.username}** n'a pas de personnage sur ce serveur.` });
      return;
    }
    await writeAuditLog({
      guildId: interaction.guildId, actor: interaction.user, action: "xp.grant",
      targetType: "player", targetId: target.id,
      details: { amount, levelAfter: result.player.level, levelsGained: result.levelsGained }
    });
    await interaction.editReply({
      content: `+${amount} XP pour **${result.player.characterName}** : niveau ${result.player.level}` +
        (result.levelsGained ? ` (+${result.levelsGained} niveau(x), +${result.pointsGained} points)` : "") + "."
    });
    return;
  }

  if (interaction.options.getSubcommand() === "evenement") {
    if (!hasAdminLevel(level, "RPG_ADMIN")) {
      await interaction.editReply({ content: "Accès refusé : Administrateur RPG requis." });
      return;
    }
    const input = { guildId: interaction.guildId, name: interaction.options.getString("nom", true), hp: interaction.options.getInteger("pv", true), minutes: interaction.options.getInteger("minutes", true) };
    try {
      const event = await startEvent(input);
      await writeAuditLog({ guildId: interaction.guildId, actor: interaction.user, action: "event.start", targetType: "worldEvent", targetId: event.id, details: { name: event.name, hp: input.hp, minutes: input.minutes } });
      await interaction.editReply({ content: `Boss mondial **${event.name}** lancé (${input.hp} PV, ${input.minutes} min). Les joueurs frappent avec \`/worldboss frapper\`.` });
    } catch (error) {
      if (error?.code !== "EVENT_RUNNING" && error?.code !== "INVALID_EVENT") throw error;
      await interaction.editReply({ content: error.code === "EVENT_RUNNING" ? "Un boss mondial est déjà en cours." : "Paramètres invalides." });
    }
    return;
  }

  if (interaction.options.getSubcommand() === "evenement-annuler") {
    if (!hasAdminLevel(level, "RPG_ADMIN")) {
      await interaction.editReply({ content: "Accès refusé : Administrateur RPG requis." });
      return;
    }
    try {
      await cancelWorldEvent(interaction.guildId);
    } catch (error) {
      if (error?.code !== "NO_EVENT") throw error;
      await interaction.editReply({ content: "Aucun boss mondial en cours." });
      return;
    }
    await writeAuditLog({ guildId: interaction.guildId, actor: interaction.user, action: "event.cancel", targetType: "worldEvent" });
    await interaction.editReply({ content: "Boss mondial annulé : aucune récompense versée." });
    return;
  }

  const labels = {
    NONE: "Aucun accès administrateur SYSTEM",
    ...ADMIN_LEVEL_LABELS
  };

  const embed = new EmbedBuilder()
    .setColor(level === "NONE" ? 0x747f8d : 0x6d5dfc)
    .setTitle(`${BOT_NAME} // ADMIN`)
    .setDescription(`Niveau détecté : **${labels[level]}**`)
    .addFields({
      name: "Configuration",
      value: "Les rôles administrateur personnalisés seront configurables dans une prochaine étape."
    });
  await interaction.editReply({ embeds: [embed] });
}
