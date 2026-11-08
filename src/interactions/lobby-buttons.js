import { MessageFlags } from "discord.js";
import { getPlayerProfile } from "../services/player-service.js";
import { startPartyDungeon } from "../services/combat-service.js";
import { openDungeonChannel } from "../services/dungeon-channel.js";
import { parseLobbyId, getLobby, joinLobby, leaveLobby, closeLobby } from "../services/lobby.js";
import { buildLobbyView, buildPartyView } from "../ui/party-view.js";
import { getDungeon } from "../data/dungeons.js";

const messages = {
  ALREADY_IN_LOBBY: "Tu es déjà dans ce groupe.",
  PARTY_FULL: "Le groupe est complet.",
  LEADER_CANNOT_LEAVE: "Le chef ne peut pas quitter : utilise « Dissoudre ».",
  NOT_IN_LOBBY: "Tu n'es pas dans ce groupe.",
  NO_PLAYER: "Tous les membres doivent avoir un personnage (`/register`).",
  PARTY_TOO_SMALL: "Il faut au moins 2 joueurs.",
  INVALID_DUNGEON: "Donjon inconnu."
};

// Names are resolved from the database each time: lobby state only keeps Discord ids.
async function namesOf(lobby) {
  return Promise.all(lobby.members.map(async (id) => (await getPlayerProfile({ guildId: lobby.guildId, discordUserId: id }))?.characterName ?? "?"));
}

export async function handleLobbyButton(interaction) {
  const parsed = parseLobbyId(interaction.customId);
  if (!parsed || !interaction.inGuild()) {
    await interaction.reply({ content: "Action invalide.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferUpdate();
  const lobby = getLobby(parsed.id);
  const userId = interaction.user.id;
  try {
    if (!lobby || lobby.guildId !== interaction.guildId) {
      await interaction.editReply({ content: "Ce groupe a expiré ou n'existe plus.", embeds: [], components: [] });
      return;
    }
    const leaderOnly = parsed.action === "start" || parsed.action === "cancel";
    if (leaderOnly && userId !== lobby.leaderId) {
      await interaction.followUp({ content: "Seul le chef du groupe peut faire ça.", flags: MessageFlags.Ephemeral });
      return;
    }
    if (parsed.action === "cancel") {
      closeLobby(lobby.id);
      await interaction.editReply({ content: "Groupe dissous.", embeds: [], components: [] });
      return;
    }
    if (parsed.action === "start") {
      const view = await startPartyDungeon({ guildId: lobby.guildId, discordUserIds: lobby.members, dungeonId: lobby.dungeonId });
      closeLobby(lobby.id);
      const opened = await openDungeonChannel(interaction.guild, { view, userIds: lobby.members, payload: buildPartyView(view) });
      await interaction.editReply(opened ? { content: `🏰 Le groupe est parti dans ${opened.channel}.`, embeds: [], components: [] } : buildPartyView(view));
      return;
    }
    if (parsed.action === "join") {
      const profile = await getPlayerProfile({ guildId: interaction.guildId, discordUserId: userId });
      if (!profile) { await interaction.followUp({ content: "Tu n'as pas encore de personnage. Utilise `/register`.", flags: MessageFlags.Ephemeral }); return; }
      const required = getDungeon(lobby.dungeonId, { includeDisabled: true }).requiredLevel;
      if (profile.level < required) { await interaction.followUp({ content: `Niveau ${required} requis pour ce donjon.`, flags: MessageFlags.Ephemeral }); return; }
      joinLobby(lobby, userId);
    } else leaveLobby(lobby, userId);
    await interaction.editReply(buildLobbyView(lobby, await namesOf(lobby)));
  } catch (error) {
    let content = messages[error?.code];
    if (error?.code === "DUNGEON_LEVEL_TOO_LOW") content = `${error.who} n'a pas le niveau ${error.requiredLevel} requis.`;
    if (error?.code === "TOO_WOUNDED") content = `${error.who ?? "Un membre"} est à 0 PV.`;
    if (error?.code === "ALREADY_IN_COMBAT") content = `${error.who ?? "Un membre"} a déjà un combat en cours.`;
    if (content) { await interaction.followUp({ content, flags: MessageFlags.Ephemeral }); return; }
    throw error;
  }
}
