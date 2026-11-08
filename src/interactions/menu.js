import { MessageFlags } from "discord.js";
import { parseMenuId, MENU_ARG } from "../systems/menu.js";
import { getPlayerProfile } from "../services/player-service.js";
import { isInRun, startFight, startTower, startDungeon } from "../services/combat-service.js";
import { getInventory, usePotion } from "../services/economy-service.js";
import { listGear, equipGear, unequipGear, upgradeGear, sellGear } from "../services/gear-service.js";
import { getQuestBoard, claimQuests } from "../services/quest-service.js";
import { getSkillSheet, learnSkill } from "../services/awakening-service.js";
import { getTowerLeaderboard } from "../services/tower-service.js";
import { openLobby } from "../services/lobby.js";
import { getDungeon } from "../data/dungeons.js";
import { getHuntMonster } from "../data/monsters.js";
import { pieceLabel, describeBonus, bonusOf } from "../systems/gear.js";
import { buildShop } from "../ui/shop-view.js";
import { buildCombatView } from "../ui/combat-view.js";
import { buildLobbyView } from "../ui/party-view.js";
import { TOO_WOUNDED } from "../ui/messages.js";
import { openDungeonChannel, channelNotice } from "../services/dungeon-channel.js";
import { allocatePoints } from "../services/progression-service.js";
import { equipmentBonus } from "../commands/profile.js";
import { STATS } from "../systems/progression.js";
import { claimText } from "../commands/quests.js";
import { messages as skillMessages } from "../commands/skills.js";
import * as V from "../ui/menu-view.js";

const messages = {
  ...skillMessages,
  NO_PLAYER: "Tu n'as pas encore de personnage. Utilise `/register`.",
  ALREADY_IN_COMBAT: "Tu as déjà un combat en cours (il expire après 15 min d'inactivité).",
  TOO_WOUNDED,
  INVALID_MONSTER: "Monstre inconnu.", INVALID_DUNGEON: "Donjon inconnu.", INVALID_ITEM: "Objet inconnu.",
  TOWER_COMPLETE: "Tu as atteint le sommet de la Tour.",
  NOTHING_TO_CLAIM: "Aucune quête accomplie à réclamer pour le moment.", ALREADY_CLAIMED: "Ces récompenses viennent d'être réclamées.",
  NO_POTION: "Tu n'as pas cette potion.", HP_FULL: "Tes PV sont déjà au maximum.",
  NO_CRYSTAL: "Tu n'as pas de Cristal de renfort.", NO_SUCH_PIECE: "Cette pièce n'existe plus dans ton inventaire.",
  ALREADY_EQUIPPED: "Cette pièce est déjà équipée.", PIECE_EQUIPPED: "Retire d'abord cette pièce avant de la vendre.",
  SLOT_EMPTY: "Cette pièce n'est plus équipée.", MAX_UPGRADE: "Cette pièce est déjà au maximum.",
  INVALID_STAT: "Attribut inconnu.", NOT_ENOUGH_POINTS: "Tu n'as pas assez de points à répartir.",
  NOT_ENOUGH_GOLD: "Tu n'as pas assez d'or.", STALE_PIECE: "Cette pièce vient de changer, réessaie."
};
// These resume the current run, everything else waits until it is over.
const RUN_OK = new Set(["home", "tower", "climb", "dso"]);
const shown = (lines) => (lines.length ? lines.join(" • ") : "aucun bonus d'équipement");

export async function handleMenu(interaction) {
  const parsed = parseMenuId(interaction.customId);
  const arg = interaction.isStringSelectMenu() ? interaction.values[0] : parsed?.arg;
  const refuse = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });
  if (!parsed || !interaction.inGuild() || (arg != null && !MENU_ARG.test(arg))) { await refuse("Ce menu n'est plus valide : relance `/menu`."); return; }
  const ids = { guildId: interaction.guildId, discordUserId: interaction.user.id };
  const { action } = parsed;
  try {
    const player = await getPlayerProfile(ids);
    if (!player) { await refuse(messages.NO_PLAYER); return; }
    if (!RUN_OK.has(action) && await isInRun(player.id)) { await refuse("⚔️ Tu es dans un donjon ou dans la Tour : termine-le avant d'utiliser le menu."); return; }

    // Gear actions return a notice, then the page is rebuilt from fresh data.
    const gearPage = async (selectedId, content = "") => {
      const data = await listGear(ids);
      return V.gearView(data, data.pieces.find((p) => p.id === selectedId) ?? null, content);
    };
    let out;
    switch (action) {
      case "home": out = V.homeView(player); break;
      case "shop": out = buildShop("POTION", player.gold); break;
      case "gear": out = await gearPage(null); break;
      case "gpick": out = await gearPage(arg); break;
      case "geq": { const r = await equipGear({ ...ids, pieceId: arg });
        out = await gearPage(arg, `Équipé : **${pieceLabel(r.def, r.rarity, r.upgrade)}** — ${describeBonus(bonusOf(r.def, r.rarity, r.upgrade), r.attackLabel)}\n**Tes attributs :** ${shown(r.attributes)}`); break; }
      case "gun": { const row = (await listGear(ids)).pieces.find((p) => p.id === arg);
        if (!row?.slot) throw Object.assign(new Error("SLOT_EMPTY"), { code: "SLOT_EMPTY" });
        const r = await unequipGear({ ...ids, slot: row.slot });
        out = await gearPage(arg, `Pièce retirée.\n**Tes attributs :** ${shown(r.attributes)}`); break; }
      case "gup": case "guc": { const r = await upgradeGear({ ...ids, pieceId: arg, useCrystal: action === "guc" });
        out = await gearPage(arg, `${r.success ? "✅ Amélioration réussie" : "❌ Échec : la pièce ne change pas"} — **${pieceLabel(r.def, r.rarity, r.upgrade)}** : ${describeBonus(r.bonus, r.attackLabel)} (−${r.cost} or, il te reste ${r.gold}).`); break; }
      case "gsl": { const r = await sellGear({ ...ids, pieceId: arg });
        out = await gearPage(null, `Vendu : **${pieceLabel(r.def, r.rarity)}** pour ${r.gold} or.`); break; }
      case "quests": out = V.questsView(await getQuestBoard(ids)); break;
      case "claim": { const text = claimText(await claimQuests(ids)); out = V.questsView(await getQuestBoard(ids), text); break; }
      case "tower": out = V.towerView(player); break;
      case "top": out = V.topView(await getTowerLeaderboard(interaction.guildId)); break;
      case "climb": out = buildCombatView(await startTower(ids)); break;
      case "dungeons": out = V.dungeonsView(); break;
      case "dpick": { const d = getDungeon(arg); if (!d) throw Object.assign(new Error("INVALID_DUNGEON"), { code: "INVALID_DUNGEON" }); out = V.dungeonsView(d); break; }
      case "dso": {
        const view = await startDungeon({ ...ids, dungeonId: arg });
        const opened = await openDungeonChannel(interaction.guild, { view, userIds: [interaction.user.id], payload: buildCombatView(view) });
        out = opened ? V.dungeonsView(getDungeon(arg), channelNotice(opened)) : buildCombatView(view); break;
      }
      case "dgr": {
        const d = getDungeon(arg);
        if (!d) throw Object.assign(new Error("INVALID_DUNGEON"), { code: "INVALID_DUNGEON" });
        if (player.level < d.requiredLevel) { await refuse(`Niveau ${d.requiredLevel} requis pour ce donjon.`); return; }
        const lobby = openLobby({ guildId: interaction.guildId, leaderId: interaction.user.id, dungeonId: d.id });
        await interaction.update(V.dungeonsView(d, "📣 Salon de groupe ouvert dans le salon : les autres joueurs peuvent le rejoindre."));
        await interaction.followUp(buildLobbyView(lobby, [player.characterName])); // public on purpose: others must see the lobby
        return;
      }
      case "skills": out = V.skillsView(await getSkillSheet(ids)); break;
      case "learn": { const r = await learnSkill({ ...ids, slot: Number(arg) });
        out = V.skillsView(await getSkillSheet(ids), `✅ **${r.skill.name}** est maintenant au niveau ${r.level} (−${r.cost} pt).`); break; }
      case "profile": out = V.profileView(player, await equipmentBonus(ids, player)); break;
      case "ppick": if (!Object.hasOwn(STATS, arg)) throw Object.assign(new Error("INVALID_STAT"), { code: "INVALID_STAT" });
        out = V.profileView(player, await equipmentBonus(ids, player), arg); break;
      case "pone": case "pfive": case "pall": {
        if (!Object.hasOwn(STATS, arg)) throw Object.assign(new Error("INVALID_STAT"), { code: "INVALID_STAT" });
        const amount = action === "pone" ? 1 : action === "pfive" ? Math.min(5, player.unspentPoints) : player.unspentPoints; // the service still refuses more than the player owns
        if (amount < 1) throw Object.assign(new Error("NOT_ENOUGH_POINTS"), { code: "NOT_ENOUGH_POINTS" });
        const after = await allocatePoints({ ...ids, stat: arg, amount });
        out = V.profileView(after, await equipmentBonus(ids, after), arg, `✅ +${amount} **${STATS[arg]}**.`); break;
      }
      case "hunts": out = V.huntsView(); break;
      case "hpick": { if (!getHuntMonster(arg)) throw Object.assign(new Error("INVALID_MONSTER"), { code: "INVALID_MONSTER" });
        out = buildCombatView(await startFight({ ...ids, kind: "HUNT", monsterId: arg })); break; }
      case "inv": out = V.inventoryView(await getInventory(ids)); break;
      case "use": { const r = await usePotion({ ...ids, itemId: arg });
        out = V.inventoryView(await getInventory(ids), `🧪 ${r.item.name} : tes PV remontent à **${r.hp} / ${r.maxHp}**.`); break; }
    }
    await interaction.update(out);
  } catch (error) {
    if (error?.code === "GEAR_LEVEL_TOO_LOW" || error?.code === "DUNGEON_LEVEL_TOO_LOW") { await refuse(`Niveau ${error.requiredLevel} requis.`); return; }
    if (messages[error?.code]) { await refuse(messages[error.code]); return; }
    throw error;
  }
}
