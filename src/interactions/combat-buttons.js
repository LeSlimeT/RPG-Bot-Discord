import { closeDungeonChannel } from "../services/dungeon-channel.js";
import { menuRow } from "../ui/menu-button.js";
import { MessageFlags } from "discord.js";
import { act } from "../services/combat-service.js";
import { buildCombatView } from "../ui/combat-view.js";
import { buildPartyView } from "../ui/party-view.js";
import { parseCombatId } from "../systems/combat.js";

const messages = {
  NOT_YOUR_FIGHT: "Ce combat n'est pas le tien.",
  FIGHT_OVER: "Ce combat est terminé.",
  NOT_YOUR_TURN: "Ce n'est pas ton tour.",
  STALE_TURN: "Action déjà jouée pour ce tour.",
  NOT_ENOUGH_MP: "Pas assez de MP pour cette compétence.",
  ON_COOLDOWN: "Cette compétence est en recharge.",
  SKILL_NOT_LEARNED: "Tu ne connais pas cette compétence.",
  NO_POTION: "Tu n'as plus cette potion.",
  HP_FULL: "Tes PV sont déjà au maximum.",
  LEADER_ONLY: "Seul le chef du groupe peut quitter le donjon.",
  INVALID_ACTION: "Action invalide."
};

export async function handleCombatButton(interaction) {
  const parsed = parseCombatId(interaction.customId);
  if (!parsed || !interaction.inGuild()) {
    await interaction.reply({ content: "Action invalide.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferUpdate();
  try {
    const view = await act({
      sessionId: parsed.sessionId, turn: parsed.turn, action: parsed.action,
      guildId: interaction.guildId, discordUserId: interaction.user.id
    });
    // End of a dungeon run (left, expelled, defeated or cleared): its private channel is deleted after a minute.
    if (view.left || view.expired || view.outcome === "LOST" || view.rewards?.dungeonCleared) closeDungeonChannel(interaction.channel);
    if (view.left) {
      await interaction.editReply({ content: "🚪 Tu as quitté le combat. Ta progression et tes PV / MP actuels sont conservés.", embeds: [], components: menuRow() });
      return;
    }
    if (view.expired) {
      await interaction.editReply({ content: "⏳ Tu as été expulsé pour inactivité. Ta progression est conservée.", embeds: [], components: menuRow() });
      return;
    }
    await interaction.editReply(view.party ? buildPartyView(view) : buildCombatView(view));
  } catch (error) {
    if (messages[error?.code]) { await interaction.followUp({ content: messages[error.code], flags: MessageFlags.Ephemeral }); return; }
    throw error;
  }
}
