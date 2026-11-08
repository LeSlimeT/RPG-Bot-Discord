import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { awaken } from "../services/awakening-service.js";
import { CLASS_BY_DIE } from "../systems/awakening.js";
import { getClassName } from "../data/classes.js";
import { getTalent, describeTalent } from "../data/talents.js";

export const data = new SlashCommandBuilder()
  .setName("awaken")
  .setDescription("Lance les dés de l'éveil : ta classe et ton talent. Cet éveil est définitif.");

const FACE = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Shown in the result so the draw is transparent: the higher the die, the better the class.
export const classTable = () => CLASS_BY_DIE.map((id, i) => `${FACE[i]} ${i + 1} — ${getClassName(id)}`).join("\n");

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply();
  try {
    // The draw is made and saved first (one-shot, safe against double clicks); the dice below only reveal it.
    const { player, cls, roll } = await awaken({ guildId: interaction.guildId, discordUserId: interaction.user.id });
    const [a, b] = roll.talentDice, talent = getTalent(roll.talentId), sum = a + b;
    await interaction.editReply({ content: `🎲 **${player.characterName}** lance le dé de classe…` });
    await wait(1200);
    await interaction.editReply({ content: `🎲 Dé de classe : ${FACE[roll.classDie - 1]} **${roll.classDie}** → **${cls.name}**` });
    await wait(1200);
    await interaction.editReply({ content: `🎲🎲 Dé de classe : **${roll.classDie}** → ${cls.name}\nTu lances les deux dés du talent…` });
    await wait(1200);
    await interaction.editReply({ content: `🎲🎲 Dé de classe : **${roll.classDie}** → ${cls.name}\nDés du talent : ${FACE[a - 1]} ${FACE[b - 1]} = **${sum}**` });
    await wait(1000);
    const embed = new EmbedBuilder().setColor(0x9b59b6).setTitle("ÉVEIL // RÉSULTAT DES DÉS")
      .setDescription(`**${player.characterName}**, le SYSTEM a parlé.\nConsulte tes compétences avec \`/skills voir\` ou dans \`/menu\`.`)
      .addFields(
        { name: `Classe — dé ${roll.classDie}/6`, value: `**${cls.name}**` },
        { name: `Talent — ${FACE[a - 1]} ${FACE[b - 1]} = ${sum}`, value: `**${talent.name}**\n${talent.lore}\nEffets : ${describeTalent(talent)}\n_Un talent est permanent : ses pourcentages s'appliquent à tes attributs (équipement compris) en combat._` },
        { name: "Table des classes (plus le dé est haut, meilleure est la classe)", value: classTable() },
        { name: "Table des talents (2 dés, de 2 à 12)", value: "2 = le plus maudit • 7 = équilibré, le plus fréquent • 12 = Élu du SYSTEM, le plus rare" }
      );
    await interaction.editReply({ content: "", embeds: [embed] });
  } catch (error) {
    const messages = {
      NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
      ALREADY_AWAKENED: "Tu es déjà éveillé. Ta classe ne peut pas être retirée."
    };
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
