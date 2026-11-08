import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { TOO_WOUNDED } from "../ui/messages.js";
import { startDungeon } from "../services/combat-service.js";
import { buildCombatView } from "../ui/combat-view.js";
import { allDungeons, getDungeon, getMonsterById } from "../data/dungeons.js";
import { getPlayerProfile } from "../services/player-service.js";
import { openLobby } from "../services/lobby.js";
import { openDungeonChannel, channelNotice } from "../services/dungeon-channel.js";
import { buildLobbyView } from "../ui/party-view.js";
import { PARTY_MAX } from "../systems/party.js";


export const data = new SlashCommandBuilder()
  .setName("dungeon")
  .setDescription("Donjons : salles de monstres, salle de repos et boss.")
  .addSubcommand((s) => s.setName("liste").setDescription("Affiche les donjons disponibles."))
  .addSubcommand((s) => s.setName("entrer").setDescription("Entre dans un donjon (solo).")
    .addStringOption((o) => o.setName("donjon").setDescription("Donjon à explorer.").setRequired(true).setAutocomplete(true)))
  .addSubcommand((s) => s.setName("groupe").setDescription(`Forme un groupe (jusqu'à ${PARTY_MAX} joueurs) pour un donjon.`)
    .addStringOption((o) => o.setName("donjon").setDescription("Donjon à explorer.").setRequired(true).setAutocomplete(true)));

export async function autocomplete(interaction) {
  const typed = interaction.options.getFocused().toLowerCase();
  await interaction.respond(allDungeons().filter((d) => d.name.toLowerCase().includes(typed)).slice(0, 25).map((d) => ({ name: `${d.name} (rang ${d.rank}, niv. ${d.requiredLevel}+)`, value: d.id })));
}

const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  ALREADY_IN_COMBAT: "Tu as déjà un combat en cours (il expire après 15 min d'inactivité).",
  TOO_WOUNDED,
  INVALID_DUNGEON: "Donjon inconnu."
};

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  const group = interaction.options.getSubcommand() === "groupe";
  await interaction.deferReply(group ? {} : { flags: MessageFlags.Ephemeral }); // the lobby and the party fight are public
  // A refused group request must not leave a public message behind: replace it with a private notice.
  const refuse = async (content) => {
    if (!group) { await interaction.editReply({ content }); return; }
    await interaction.deleteReply();
    await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
  };
  try {
    if (group) {
      const dungeon = getDungeon(interaction.options.getString("donjon", true));
      if (!dungeon) { await refuse(messages.INVALID_DUNGEON); return; }
      const profile = await getPlayerProfile({ guildId: interaction.guildId, discordUserId: interaction.user.id });
      if (!profile) { await refuse(messages.NO_PLAYER); return; }
      if (profile.level < dungeon.requiredLevel) { await refuse(`Niveau ${dungeon.requiredLevel} requis pour ce donjon.`); return; }
      const lobby = openLobby({ guildId: interaction.guildId, leaderId: interaction.user.id, dungeonId: dungeon.id });
      await interaction.editReply(buildLobbyView(lobby, [profile.characterName]));
      return;
    }
    if (interaction.options.getSubcommand() === "liste") {
      const embed = new EmbedBuilder().setColor(0x9b59b6).setTitle("DONJONS // SYSTEM")
        .setDescription(allDungeons().map((d) =>
          `**${d.name}** — rang ${d.rank} • niveau ${d.requiredLevel}+\n${d.rooms} salles, repos, boss : ${getMonsterById(d.boss).name} • bonus de clôture +${d.clearXp} XP`).join("\n\n"))
        .setFooter({ text: "Les points de vie sont conservés d'une salle à l'autre. La salle de repos soigne 40 %." });
      await interaction.editReply({ embeds: [embed] });
      return;
    }
    const view = await startDungeon({
      guildId: interaction.guildId, discordUserId: interaction.user.id, dungeonId: interaction.options.getString("donjon", true)
    });
    const opened = await openDungeonChannel(interaction.guild, { view, userIds: [interaction.user.id], payload: buildCombatView(view) });
    await interaction.editReply(opened ? { content: channelNotice(opened) } : buildCombatView(view));
  } catch (error) {
    if (error?.code === "DUNGEON_LEVEL_TOO_LOW") { await refuse(`Niveau ${error.requiredLevel} requis pour ce donjon.`); return; }
    if (messages[error?.code]) { await refuse(messages[error.code]); return; }
    throw error;
  }
}
