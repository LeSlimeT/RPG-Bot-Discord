import { menuRow } from "./menu-button.js";
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from "discord.js";
import { combatId } from "../systems/combat.js";
import { actorOf, PARTY_MAX, PARTY_MIN } from "../systems/party.js";
import { lobbyId } from "../services/lobby.js";
import { describeLoot } from "../systems/loot.js";
import { monsterLabel } from "./combat-view.js";
import { getDungeon } from "../data/dungeons.js";

const bar = (value, max, width = 10) => {
  const filled = Math.round((width * Math.max(0, value)) / max);
  return "█".repeat(filled) + "░".repeat(width - filled);
};

export function buildLobbyView(lobby, names) {
  const dungeon = getDungeon(lobby.dungeonId, { includeDisabled: true });
  const embed = new EmbedBuilder().setColor(0x9b59b6)
    .setTitle(`GROUPE // ${dungeon.name}`)
    .setDescription(`Rang ${dungeon.rank} • niveau ${dungeon.requiredLevel}+ requis\n\n${names.map((n, i) => `${i === 0 ? "👑" : "⚔️"} ${n}`).join("\n")}`)
    .setFooter({ text: `${lobby.members.length}/${PARTY_MAX} joueurs • ${PARTY_MIN} minimum • le chef lance l'expédition` });
  const button = (action, label, style, disabled = false) =>
    new ButtonBuilder().setCustomId(lobbyId(lobby.id, action)).setLabel(label).setStyle(style).setDisabled(disabled);
  return {
    content: "", embeds: [embed],
    components: [new ActionRowBuilder().addComponents(
      button("join", "Rejoindre", ButtonStyle.Primary, lobby.members.length >= PARTY_MAX),
      button("leave", "Quitter", ButtonStyle.Secondary),
      button("start", "Lancer", ButtonStyle.Success, lobby.members.length < PARTY_MIN),
      button("cancel", "Dissoudre", ButtonStyle.Danger)
    )]
  };
}

export function buildPartyView(v) {
  const { monster, state, log, outcome, rewards, members } = v;
  const en = state.enemy;
  const actorId = actorOf(state);
  const color = outcome === "WON" ? 0xf1c40f : outcome === "LOST" ? 0x747f8d : 0xe74c3c;
  const statuses = [en.bleed && "🩸 Saignement", en.weaken > 0 && "⬇️ Affaibli", en.stun > 0 && "💫 Étourdi"].filter(Boolean);

  const embed = new EmbedBuilder().setColor(color)
    .setTitle(`DONJON // ${v.dungeon.name} — Salle ${v.dungeon.room}/${v.dungeon.total} // ${monsterLabel({ monster, dungeon: v.dungeon })}`)
    .addFields({ name: `Ennemi (niv. ${monster.level}) — ${Math.max(0, en.hp)} / ${monster.hp} HP`, value: `\`${bar(en.hp, monster.hp, 16)}\`${statuses.length ? `\n${statuses.join(" • ")}` : ""}` })
    .setFooter({ text: `Action ${v.turn}` });
  for (const m of members) {
    const s = state.members[m.id];
    const down = s.hp <= 0;
    embed.addFields({
      name: `${down ? "💀" : m.id === actorId && !outcome ? "▶️" : state.done.includes(m.id) ? "✅" : "⚔️"} ${m.name}`,
      value: `\`${bar(s.hp, m.stats.maxHp)}\` ${Math.max(0, s.hp)}/${m.stats.maxHp} HP • ${s.mp}/${m.stats.maxMp} MP`,
      inline: true
    });
  }
  if (log.length) embed.setDescription(log.join("\n"));

  if (outcome === "WON") {
    const lines = [rewards.dungeonCleared
      ? `**DONJON TERMINÉ** — +${rewards.xp} XP chacun (dont ${rewards.bonus} de bonus de clôture)`
      : `**VICTOIRE** — +${rewards.xp} XP chacun`];
    for (const g of rewards.members) {
      lines.push(`${g.name} : ${describeLoot(g.loot).join(" • ")}`);
      if (g.levelsGained) lines.push(`${g.name} : niveau ${g.level} atteint (+${g.pointsGained} points).`);
    }
    embed.addFields({ name: "Récompenses", value: lines.join("\n") });
  } else if (outcome === "LOST") {
    embed.addFields({ name: "DÉFAITE", value: "Tout le groupe est à terre : le donjon est perdu. L'XP des salles déjà vaincues est conservée." });
  }
  if (outcome) return { content: "", embeds: [embed], components: menuRow() };

  const actor = members.find((m) => m.id === actorId);
  const cd = state.members[actorId].cd;
  const mp = state.members[actorId].mp;
  const button = (action, label, style, disabled = false) =>
    new ButtonBuilder().setCustomId(combatId(v.sessionId, v.turn, action)).setLabel(label).setStyle(style).setDisabled(disabled);
  const rows = [new ActionRowBuilder().addComponents(
    button("attack", "⚔️ Attaque", ButtonStyle.Primary),
    button("defend", "🛡️ Défense", ButtonStyle.Secondary),
    button("dodge", "💨 Esquive", ButtonStyle.Secondary),
    button("leave", "🚪 Quitter", ButtonStyle.Danger)
  )];
  const actives = actor.learned.filter((l) => !l.skill.effect.passive);
  if (actives.length) {
    rows.push(new ActionRowBuilder().addComponents(actives.map(({ skill }) => {
      const wait = cd[skill.id] ?? 0;
      return button(`s${skill.slot}`, `${skill.name} (${skill.manaCost} MP${wait ? ` ⏳${wait}` : ""})`, ButtonStyle.Success, wait > 0 || mp < skill.manaCost);
    })));
  }
  return { content: `🎯 Au tour de <@${actor.discordUserId}>`, embeds: [embed], components: rows };
}
