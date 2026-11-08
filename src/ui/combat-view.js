import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from "discord.js";
import { menuRow } from "./menu-button.js";
import { combatId } from "../systems/combat.js";
import { describeLoot } from "../systems/loot.js";
import { KIND_LABEL, TOWER_TAG } from "../systems/tower.js";

const bar = (value, max, width = 12) => {
  const filled = Math.round((width * Math.max(0, value)) / max);
  return "█".repeat(filled) + "░".repeat(width - filled);
};

// "Name [BOSS]": tower trials are mini bosses, tower guardians are guardians, a dungeon's last room is the boss.
export const monsterLabel = ({ monster, tower, dungeon }) => {
  const tag = tower ? TOWER_TAG[tower.kind] : dungeon?.boss ? "BOSS" : null;
  return tag ? `${monster.name} [${tag}]` : monster.name;
};

export function buildCombatView(v) {
  const { monster, stats, state, learned, log, outcome, rewards } = v;
  const { player: pl, enemy: en } = state;
  const color = outcome === "WON" ? 0xf1c40f : outcome === "LOST" ? 0x747f8d : 0xe74c3c;
  const statuses = [en.bleed && "🩸 Saignement", en.weaken > 0 && "⬇️ Affaibli", en.stun > 0 && "💫 Étourdi"].filter(Boolean);

  const embed = new EmbedBuilder().setColor(color)
    .setTitle(v.tower
      ? `TOUR // ${KIND_LABEL[v.tower.kind]} ${v.tower.floor} // ${monsterLabel(v)}`
      : v.dungeon
      ? `DONJON // ${v.dungeon.name} — Salle ${v.dungeon.room}/${v.dungeon.total} // ${monsterLabel(v)}`
      : `${v.kind === "RANK_EXAM" ? "EXAMEN DE RANG" : "COMBAT"} // ${monster.name} (niv. ${monster.level})`)
    .addFields(
      { name: `Ennemi (niv. ${monster.level}) — ${Math.max(0, en.hp)} / ${monster.hp} HP`, value: `\`${bar(en.hp, monster.hp)}\`${statuses.length ? `\n${statuses.join(" • ")}` : ""}` },
      { name: `Toi — ${Math.max(0, pl.hp)} / ${stats.maxHp} HP`, value: `\`${bar(pl.hp, stats.maxHp)}\`` },
      { name: `MP — ${pl.mp} / ${stats.maxMp}`, value: `\`${bar(pl.mp, stats.maxMp)}\`` }
    ).setFooter({ text: v.tower?.turnLimit ? `Tour ${v.turn}/${v.tower.turnLimit} — épreuve chronométrée` : `Tour ${v.turn}` });
  if (log.length) embed.setDescription(log.join("\n"));

  if (outcome === "WON") {
    const lines = [rewards.dungeonCleared
      ? `**DONJON TERMINÉ** — +${rewards.xp} XP (dont ${rewards.bonus} de bonus de clôture)`
      : `**VICTOIRE** — +${rewards.xp} XP`];
    if (rewards.loot) lines.push(...describeLoot(rewards.loot));
    if (rewards.levelsGained) lines.push(`Niveau ${rewards.level} atteint (+${rewards.pointsGained} points à répartir).`);
    if (rewards.towerFloor) lines.push(`🗼 Étage ${rewards.towerFloor} franchi ! Utilise \`/tower monter\` pour continuer.`);
    if (rewards.promotedTo) lines.push(`🏆 Examen réussi : tu passes **Rang ${rewards.promotedTo}** !`);
    embed.addFields({ name: "Récompenses", value: lines.join("\n") });
  } else if (outcome === "LOST") {
    embed.addFields({ name: "DÉFAITE", value: v.tower ? "Tu es vaincu. Ta progression dans la tour est conservée : réessaie cet étage quand tu es prêt." : v.dungeon ? "Tu es vaincu : le donjon est perdu. L'XP des salles déjà vaincues est conservée." : "Tu es vaincu. Aucune perte, réessaie quand tu es prêt." });
  }
  if (outcome) return { embeds: [embed], components: menuRow() };

  const button = (action, label, style, disabled = false) =>
    new ButtonBuilder().setCustomId(combatId(v.sessionId, v.turn, action)).setLabel(label).setStyle(style).setDisabled(disabled);
  const rows = [new ActionRowBuilder().addComponents(
    button("attack", "⚔️ Attaque", ButtonStyle.Primary),
    button("defend", "🛡️ Défense", ButtonStyle.Secondary),
    button("dodge", "💨 Esquive", ButtonStyle.Secondary),
    button("leave", v.tower || v.dungeon ? "🚪 Quitter" : "🏃 Fuir", ButtonStyle.Danger)
  )];
  const actives = learned.filter((l) => !l.skill.effect.passive);
  if (actives.length) {
    rows.push(new ActionRowBuilder().addComponents(actives.map(({ skill }) => {
      const cd = pl.cd[skill.id] ?? 0;
      return button(`s${skill.slot}`, `${skill.name} (${skill.manaCost} MP${cd ? ` ⏳${cd}` : ""})`, ButtonStyle.Success, cd > 0 || pl.mp < skill.manaCost);
    })));
  }
  if (v.potions?.length) {
    rows.push(new ActionRowBuilder().addComponents(v.potions.map((p) =>
      button(`p${p.slot}`, `🧪 ${p.name} ×${p.qty}`, ButtonStyle.Success, pl.hp >= stats.maxHp))));
  }
  return { embeds: [embed], components: rows };
}
