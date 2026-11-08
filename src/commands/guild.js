import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { createGuild, joinGuild, leaveGuild, kickMember, getGuildInfo, listGuilds } from "../services/guild-service.js";
import { GUILD_MAX, CREATE_COST, MISSION_REWARD } from "../systems/guild.js";

export const data = new SlashCommandBuilder()
  .setName("guild")
  .setDescription("Les guildes de chasseurs.")
  .addSubcommand((s) => s.setName("creer").setDescription(`Fonde une guilde (${CREATE_COST} or).`)
    .addStringOption((o) => o.setName("nom").setDescription("3 à 20 caractères : lettres, chiffres, espaces, ' _ -").setRequired(true).setMinLength(3).setMaxLength(20)))
  .addSubcommand((s) => s.setName("rejoindre").setDescription("Rejoins une guilde ouverte.")
    .addStringOption((o) => o.setName("nom").setDescription("Nom de la guilde.").setRequired(true).setAutocomplete(true)))
  .addSubcommand((s) => s.setName("quitter").setDescription("Quitte ta guilde."))
  .addSubcommand((s) => s.setName("expulser").setDescription("Chef seulement : retire un membre.")
    .addUserOption((o) => o.setName("joueur").setDescription("Le membre à expulser.").setRequired(true)))
  .addSubcommand((s) => s.setName("info").setDescription("Ta guilde, ses membres et sa mission de la semaine."))
  .addSubcommand((s) => s.setName("liste").setDescription("Les guildes du serveur."));

export async function autocomplete(interaction) {
  if (!interaction.inGuild()) { await interaction.respond([]); return; }
  const typed = interaction.options.getFocused().toLowerCase();
  const guilds = await listGuilds({ guildId: interaction.guildId });
  await interaction.respond(guilds.filter((g) => g.name.toLowerCase().includes(typed)).map((g) => ({ name: `${g.name} (${g.members}/${GUILD_MAX})`, value: g.name })));
}

const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  INVALID_NAME: "Nom invalide : 3 à 20 caractères, lettres, chiffres, espaces, ' _ -.",
  ALREADY_IN_GUILD: "Tu es déjà dans une guilde : quitte-la d'abord avec `/guild quitter`.",
  NAME_TAKEN: "Ce nom est déjà pris.",
  NOT_ENOUGH_GOLD: `Il te faut ${CREATE_COST} or pour fonder une guilde.`,
  GUILD_NOT_FOUND: "Guilde introuvable.",
  GUILD_FULL: `Cette guilde est complète (${GUILD_MAX} membres).`,
  NOT_IN_GUILD: "Tu n'es dans aucune guilde.",
  NOT_LEADER: "Seul le chef de la guilde peut faire ça.",
  NOT_A_MEMBER: "Ce joueur n'est pas un autre membre de ta guilde."
};

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const ids = { guildId: interaction.guildId, discordUserId: interaction.user.id };
  try {
    const sub = interaction.options.getSubcommand();
    if (sub === "creer") {
      const r = await createGuild({ ...ids, name: interaction.options.getString("nom", true) });
      await interaction.editReply({ content: `Guilde **${r.name}** fondée (−${CREATE_COST} or, il te reste ${r.gold}). Les autres joueurs la rejoignent avec \`/guild rejoindre\`.` });
    } else if (sub === "rejoindre") {
      const r = await joinGuild({ ...ids, name: interaction.options.getString("nom", true) });
      await interaction.editReply({ content: `Tu as rejoint la guilde **${r.name}**.` });
    } else if (sub === "quitter") {
      const r = await leaveGuild(ids);
      await interaction.editReply({ content: `Tu as quitté **${r.name}**.${r.disbanded ? " La guilde est dissoute." : ""}${r.newLeader ? ` ${r.newLeader} en devient le chef.` : ""}` });
    } else if (sub === "expulser") {
      const r = await kickMember({ ...ids, targetDiscordId: interaction.options.getUser("joueur", true).id });
      await interaction.editReply({ content: `${r.name} a été expulsé de la guilde.` });
    } else if (sub === "info") {
      const g = await getGuildInfo(ids);
      const members = g.members.map((m) => `${m.id === g.leaderId ? "👑" : "▫️"} **${m.characterName}** — niv. ${m.level}, rang ${m.rank}`).join("\n");
      const m = g.mission;
      await interaction.editReply({ embeds: [new EmbedBuilder().setColor(0x3498db).setTitle(`GUILDE // ${g.name}`)
        .addFields({ name: `Membres (${g.members.length}/${GUILD_MAX})`, value: members.slice(0, 1000) },
          { name: "Mission de la semaine", value: `Vaincre des monstres ensemble : **${m.progress} / ${m.target}**\n${m.done ? "✅ Terminée : récompense versée." : `Récompense : ${MISSION_REWARD} or pour chaque membre. Remise à zéro chaque lundi (UTC).`}` })] });
    } else {
      const list = await listGuilds({ guildId: interaction.guildId });
      await interaction.editReply({ content: list.length ? list.map((g) => `**${g.name}** — ${g.members}/${GUILD_MAX} membres, chef : ${g.leader}`).join("\n") : "Aucune guilde pour l'instant. Fonde la première avec `/guild creer`." });
    }
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
