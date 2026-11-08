import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { startTower } from "../services/combat-service.js";
import { getTowerLeaderboard } from "../services/tower-service.js";
import { getPlayerProfile } from "../services/player-service.js";
import { buildCombatView } from "../ui/combat-view.js";
import { currentHpOf } from "../systems/health.js";
import { TOO_WOUNDED } from "../ui/messages.js";
import { towerMonster, KIND_LABEL, MAX_FLOOR } from "../systems/tower.js";

export const data = new SlashCommandBuilder()
  .setName("tower")
  .setDescription("La Tour : une infinité d'étages, des épreuves et des gardiens.")
  .addSubcommand((s) => s.setName("monter").setDescription("Affronte ton prochain étage."))
  .addSubcommand((s) => s.setName("etage").setDescription("Affiche ta progression et ton prochain étage."))
  .addSubcommand((s) => s.setName("classement").setDescription("Classement de la Tour du serveur."));

const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  ALREADY_IN_COMBAT: "Tu as déjà un combat en cours (il expire après 15 min d'inactivité).",
  TOO_WOUNDED,
  TOWER_COMPLETE: "Tu as atteint le sommet de la Tour."
};

// null once the top is reached.
export function towerEmbed(profile) {
  const next = profile.towerFloor + 1;
  if (next > MAX_FLOOR) return null;
  const m = towerMonster(next);
  const rule = m.turnLimit ? `\nÉpreuve chronométrée : ${m.turnLimit} tours maximum.` : "";
  return new EmbedBuilder().setColor(0x3498db).setTitle("TOUR // PROGRESSION")
    .setDescription(`Étage le plus haut franchi : **${profile.towerFloor}**\nPV : **${currentHpOf(profile)} / ${profile.maxHp}** (aucun soin entre les étages ; regain lent avec le temps ou potions)\n\nProchain : **${KIND_LABEL[m.kind]} ${next}** — ${m.name} (niv. ${m.level}) • ${m.hp} HP • +${m.xp} XP${rule}`);
}

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply(sub === "classement" ? {} : { flags: MessageFlags.Ephemeral });
  try {
    if (sub === "classement") {
      const rows = await getTowerLeaderboard(interaction.guildId);
      const text = rows.length
        ? rows.map((p, i) => `**${i + 1}.** ${p.characterName} — Étage ${p.towerFloor} • Niv. ${p.level}`).join("\n")
        : "Personne n'a encore gravi la Tour.";
      await interaction.editReply({ embeds: [new EmbedBuilder().setColor(0x3498db).setTitle("TOUR // TOP 10").setDescription(text)], allowedMentions: { parse: [] } });
      return;
    }
    if (sub === "etage") {
      const profile = await getPlayerProfile({ guildId: interaction.guildId, discordUserId: interaction.user.id });
      if (!profile) { await interaction.editReply({ content: messages.NO_PLAYER }); return; }
      await interaction.editReply(towerEmbed(profile) ? { embeds: [towerEmbed(profile)] } : { content: messages.TOWER_COMPLETE });
      return;
    }
    const view = await startTower({ guildId: interaction.guildId, discordUserId: interaction.user.id });
    await interaction.editReply(buildCombatView(view));
  } catch (error) {
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
