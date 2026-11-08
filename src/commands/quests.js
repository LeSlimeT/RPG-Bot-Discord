import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { describeLoot } from "../systems/loot.js";
import { getQuestBoard, claimQuests } from "../services/quest-service.js";

export const data = new SlashCommandBuilder()
  .setName("quests")
  .setDescription("Tes quêtes.")
  .addSubcommand((s) => s.setName("voir").setDescription("Affiche tes quêtes en cours."))
  .addSubcommand((s) => s.setName("reclamer").setDescription("Réclame les récompenses de toutes tes quêtes accomplies."));

const SECTIONS = [
  ["DAILY", false, "Quotidiennes"],
  ["MAIN", false, "Principale"],
  ["SECONDARY", false, "Secondaires"],
  ["SECONDARY", true, "Cachées"]
];
export const COUNTED = new Set(["KILL", "LEARN_SKILL", "LEVEL"]);

export const claimText = (r) => `Quêtes réclamées : ${r.quests.map((q) => `**${q.title}**`).join(", ")}\n+${r.xp} XP\n${describeLoot(r.loot).join("\n")}` +
  (r.levelsGained ? ` — niveau ${r.level} atteint (+${r.pointsGained} points à répartir)` : "") + ".";
function line({ quest, progress, target, done, claimed }) {
  const state = claimed ? "✔ réclamée" : done ? "✅ à réclamer" : COUNTED.has(quest.objective.kind) ? `${progress}/${target}` : "en cours";
  return `**${quest.title}** — ${state} • +${quest.xp} XP • +${quest.gold} or • 🧪\n${quest.description}`;
}

export function questEmbed({ entries, resetAt }) {
  const embed = new EmbedBuilder().setColor(0x6d5dfc).setTitle("QUÊTES // SYSTEM");
  for (const [type, hidden, name] of SECTIONS) {
    const shown = entries.filter((e) => e.visible && e.quest.type === type && Boolean(e.quest.hidden) === hidden);
    if (shown.length) embed.addFields({ name, value: shown.map(line).join("\n\n").slice(0, 1024) });
  }
  const minutes = Math.max(1, Math.ceil((resetAt - Date.now()) / 60000));
  return embed.setFooter({ text: `Quotidiennes : réinitialisation dans ${Math.floor(minutes / 60)} h ${minutes % 60} min (00:00 UTC) • /quests reclamer` });
}

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const ids = { guildId: interaction.guildId, discordUserId: interaction.user.id };
  try {
    if (interaction.options.getSubcommand() === "reclamer") {
      const r = await claimQuests(ids);
      await interaction.editReply({ content: claimText(r) });
      return;
    }
    await interaction.editReply({ embeds: [questEmbed(await getQuestBoard(ids))] });
  } catch (error) {
    const messages = {
      NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
      NOTHING_TO_CLAIM: "Aucune quête accomplie à réclamer pour le moment.",
      ALREADY_CLAIMED: "Ces récompenses viennent d'être réclamées."
    };
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
