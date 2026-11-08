import { MessageFlags } from "discord.js";
import { parseDuelId, getChallenge, takeChallenge } from "../systems/duel.js";
import { settleDuel } from "../services/duel-service.js";

const messages = {
  NO_PLAYER: "Les deux joueurs doivent avoir un personnage.",
  IN_RUN: "⚔️ L'un des joueurs est dans un donjon ou dans la Tour : duel annulé."
};

export async function handleDuelButton(interaction) {
  const parsed = parseDuelId(interaction.customId);
  if (!parsed || !interaction.inGuild()) { await interaction.reply({ content: "Action invalide.", flags: MessageFlags.Ephemeral }); return; }
  const c = getChallenge(parsed.id);
  if (!c || c.guildId !== interaction.guildId) { await interaction.update({ content: "Ce défi a expiré ou n'existe plus.", components: [] }); return; }
  const userId = interaction.user.id;
  // The target answers; the challenger can only withdraw.
  if (userId !== c.targetId && !(parsed.action === "decline" && userId === c.challengerId)) {
    await interaction.reply({ content: "Ce défi ne t'est pas destiné.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (!takeChallenge(c.id)) { await interaction.update({ content: "Ce défi a expiré ou n'existe plus.", components: [] }); return; }
  if (parsed.action === "decline") { await interaction.update({ content: "Défi refusé ou retiré.", components: [] }); return; }
  try {
    const r = await settleDuel(c);
    await interaction.update({ content: `⚔️ **${r.winner.name}** bat **${r.loser.name}** en ${r.rounds} tours !\n${r.winner.name} : ${r.winner.wins} V / ${r.winner.losses} D • ${r.loser.name} : ${r.loser.wins} V / ${r.loser.losses} D`, components: [] });
  } catch (error) {
    if (messages[error?.code]) { await interaction.update({ content: messages[error.code], components: [] }); return; }
    throw error;
  }
}
