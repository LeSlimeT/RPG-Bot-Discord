import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from "discord.js";
import { strikeWorldBoss, getWorldEvent } from "../services/world-event-service.js";
import { PARTICIPATION_GOLD } from "../systems/world-event.js";

export const data = new SlashCommandBuilder()
  .setName("worldboss")
  .setDescription("Le boss mondial du serveur.")
  .addSubcommand((s) => s.setName("voir").setDescription("L'événement en cours, ses PV et le classement des dégâts."))
  .addSubcommand((s) => s.setName("frapper").setDescription("Frappe le boss mondial (une frappe toutes les 5 minutes, sans risque)."));

const messages = {
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  NO_EVENT: "Aucun boss mondial en ce moment.",
  STALE_EVENT: "Le boss vient d'être touché par un autre joueur : réessaie."
};
const minutes = (ms) => `${Math.ceil(ms / 60000)} min`;
const rewardText = (r) => `💰 +${r.gold} or${r.items.length ? " • 💎 Cristal de renfort" : ""}`;

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Commande disponible uniquement sur un serveur.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const ids = { guildId: interaction.guildId, discordUserId: interaction.user.id };
  try {
    if (interaction.options.getSubcommand() === "frapper") {
      const r = await strikeWorldBoss(ids);
      if (r.over) { await interaction.editReply({ content: `Le délai est écoulé : **${r.name}** a survécu. Les participants ont reçu la moitié de l'or.` }); return; }
      await interaction.editReply({ content: `⚔️ Tu infliges **${r.damage}** dégâts${r.crit ? " (**critique !**)" : ""} à **${r.name}**.\nPV restants : **${r.hp} / ${r.maxHp}**.${r.defeated ? `\n🏆 Le boss est vaincu ! Ta récompense : ${rewardText(r.reward)}` : ""}` });
      return;
    }
    const v = await getWorldEvent(ids);
    if (!v) { await interaction.editReply({ content: messages.NO_EVENT }); return; }
    const ranking = v.top.length ? v.top.map((t, i) => `${i + 1}. **${t.name}** — ${t.damage}`).join("\n") : "Personne n'a encore frappé.";
    await interaction.editReply({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setTitle(`BOSS MONDIAL // ${v.event.name}`)
      .setDescription(`PV : **${v.event.hp} / ${v.event.maxHp}**\nFin <t:${Math.floor(v.event.endsAt.getTime() / 1000)}:R>`)
      .addFields({ name: "Classement des dégâts", value: ranking }, { name: "Toi", value: `${v.myDamage} dégâts • ${v.waitMs ? `prochaine frappe dans ${minutes(v.waitMs)}` : "frappe prête"}` })
      .setFooter({ text: `Vaincu : ${PARTICIPATION_GOLD} or + part des dégâts, cristal dès 10 % • Non vaincu à temps : moitié de l'or` })] });
  } catch (error) {
    if (error?.code === "COOLDOWN") { await interaction.editReply({ content: `Ta prochaine frappe sera prête dans ${minutes(error.waitMs)}.` }); return; }
    if (messages[error?.code]) { await interaction.editReply({ content: messages[error.code] }); return; }
    throw error;
  }
}
