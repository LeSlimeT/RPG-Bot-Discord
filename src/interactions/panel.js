import { MessageFlags } from "discord.js";
import { getAdminLevel, hasAdminLevel } from "../services/admin-permissions.js";
import { writeAuditLog } from "../services/audit-log.js";
import * as svc from "../services/admin-player-service.js";
import * as content from "../services/content-service.js";
import { startEvent } from "../services/world-event-service.js";
import { SETTINGS, setting } from "../data/settings.js";
import { getGear } from "../data/gear.js";
import { getMonsterById } from "../data/dungeons.js";
import { FORMS, ints, number } from "../systems/panel-forms.js";
import { newDraft, applyPick, applyText, setBonus, saveDraft, loadDraft, dropDraft, BONUS_KEYS } from "../systems/content-draft.js";
import * as ui from "../ui/panel-view.js";
import { ERRORS } from "../systems/admin-errors.js";

const LISTS = {
  monster: { rows: content.listMonsters, create: content.createMonster, update: content.updateMonster },
  gear: { rows: content.listCustomGear, create: content.createGear, update: content.updateGear },
  dungeon: { rows: content.listDungeons, create: content.createDungeon, update: content.updateDungeon }
};


// One entry point for every panel interaction. Permission is checked on each one (not only when the panel opens),
// and every value coming back from a menu, button or modal is validated again by the services.
export async function handlePanel(interaction) {
  const reply = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });
  if (!interaction.inGuild()) { await reply("Utilisable uniquement sur un serveur."); return; }
  const level = await getAdminLevel(interaction.member, interaction.guildId);
  if (!hasAdminLevel(level, "RPG_ADMIN")) { await reply("Accès refusé : Administrateur RPG requis."); return; }

  const guildId = interaction.guildId;
  const [, a, b, c, d] = interaction.customId.split(":");
  const picked = interaction.values?.[0];
  const show = (v) => interaction.update(v);
  const audit = (action, targetType, targetId, details) => writeAuditLog({ guildId, actor: interaction.user, action, targetType, targetId, details });
  const rowOf = async (kind, id) => (await LISTS[kind].rows()).find((r) => r.id === id) ?? Promise.reject(Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" }));
  const playerIds = (userId) => ({ guildId, discordUserId: String(userId) });
  const playerScreen = async (userId, note) => show(ui.playerView(await svc.getPlayerInfo(playerIds(userId)), userId, note));

  try {
    if (a === "home") return show(ui.homeView());

    if (a === "menu") {
      if (b === "players") return show(ui.playersView());
      if (b === "settings") return show(ui.settingsView(await content.listSettings()));
      if (b === "event") return show(ui.eventView(await content.activeEvent(guildId)));
      if (LISTS[b]) return show(ui.listView(b, await LISTS[b].rows()));
    }

    if (a === "pick") {
      const id = picked ?? c;
      if (b === "settings") { if (!Object.hasOwn(SETTINGS, id)) throw Object.assign(new Error("x"), { code: "UNKNOWN_SETTING" }); return show(ui.settingDetailView(id, (await content.listSettings()).has(id))); }
      if (LISTS[b]) return show(ui.detailView(b, await rowOf(b, id)));
    }

    // ---- create / edit wizard: the draft lives in memory, every menu choice is checked again by content-draft and the services ----
    const draftState = (kind) => loadDraft(interaction.user.id, kind) ?? Promise.reject(Object.assign(new Error("DRAFT_EXPIRED"), { code: "DRAFT_EXPIRED" }));
    const keep = (kind, st, patch) => { const next = { ...st, ...patch }; saveDraft(interaction.user.id, kind, next); return next; };
    if (a === "new" && b === "event") return interaction.showModal(ui.modal("panel:m:event:new", "event"));
    if (a === "new" && LISTS[b]) { saveDraft(interaction.user.id, b, { draft: newDraft(b), editId: null, page: 0, mpage: 0 }); return show(ui.draftView(b, loadDraft(interaction.user.id, b))); }
    if (a === "dr" && LISTS[b]) {
      const st = await draftState(b);
      if (c === "stat") return interaction.showModal(ui.simpleModal(`panel:ds:${b}:${picked}`, "Points de statistique", "Points (1 à 500, 0 pour retirer)", String(st.draft.bonus?.[picked] ?? 0)));
      const value = c === "pool" ? interaction.values : picked;
      if (c === "boss" && !getMonsterById(picked)) throw Object.assign(new Error("INVALID_BOSS"), { code: "INVALID_BOSS" });
      return show(ui.draftView(b, keep(b, st, { draft: applyPick(b, st.draft, c, value, { pageIds: ui.monsterPageIds(st.mpage) }) })));
    }
    if (a === "dp" && b === "dungeon") {
      const st = await draftState(b);
      const patch = c === "0" ? { page: 0 } : c === "1" ? { page: 1 } : c === "mprev" ? { mpage: Math.max(0, st.mpage - 1) } : c === "mnext" ? { mpage: Math.min(ui.monsterPages() - 1, st.mpage + 1) } : {};
      return show(ui.draftView(b, keep(b, st, patch)));
    }
    if (a === "dn" && LISTS[b]) return interaction.showModal(ui.draftModal(b, (await draftState(b)).draft));
    if (a === "dm" && LISTS[b] && interaction.isModalSubmit()) {
      const st = await draftState(b), values = Object.fromEntries(ui.TEXT_FIELDS[b].map((f) => [f, interaction.fields.getTextInputValue(f)]));
      return show(ui.draftView(b, keep(b, st, { draft: applyText(b, st.draft, values) })));
    }
    if (a === "ds" && b === "gear" && interaction.isModalSubmit()) {
      if (!BONUS_KEYS.includes(c)) throw Object.assign(new Error("INVALID_BONUS"), { code: "INVALID_BONUS" });
      const st = await draftState(b), [points] = ints(interaction.fields.getTextInputValue("value"), 1);
      return show(ui.draftView(b, keep(b, st, { draft: setBonus(st.draft, c, points) })));
    }
    if (a === "dno" && LISTS[b]) { dropDraft(interaction.user.id, b); return show(ui.listView(b, await LISTS[b].rows())); }
    if (a === "dok" && LISTS[b]) {
      const st = await draftState(b), input = st.draft;
      const row = st.editId ? await LISTS[b].update(st.editId, input) : await LISTS[b].create(input);
      await audit(`${b}.${st.editId ? "update" : "create"}`, b, row.id, row);
      dropDraft(interaction.user.id, b);
      return show(ui.detailView(b, row, "✅ Enregistré."));
    }

    if (a === "edit") {
      if (b === "settings") { if (!Object.hasOwn(SETTINGS, c)) throw Object.assign(new Error("x"), { code: "UNKNOWN_SETTING" }); return interaction.showModal(ui.simpleModal(`panel:m:settings:${c}`, "Réglage", SETTINGS[c].label, setting(c))); }
      if (LISTS[b]) { const row = await rowOf(b, c); saveDraft(interaction.user.id, b, { draft: newDraft(b, row), editId: c, page: 0, mpage: 0 }); return show(ui.draftView(b, loadDraft(interaction.user.id, b))); }
    }

    if (a === "m" && interaction.isModalSubmit()) {
      const values = Object.fromEntries((b === "settings" ? [{ id: "value" }] : FORMS[b]?.fields ?? []).map((f) => [f.id, interaction.fields.getTextInputValue(f.id)]));
      if (b !== "settings" && b !== "event") { await reply("Action inconnue."); return; }
      if (b === "settings") {
        await content.changeSetting(c, number(values.value));
        await audit("setting.change", "setting", c, { key: c, value: number(values.value) });
        return show(ui.settingDetailView(c, true));
      }
      if (b === "event") {
        const input = FORMS.event.parse(values);
        const event = await startEvent({ guildId, ...input });
        await audit("event.start", "worldEvent", event.id, input);
        return show(ui.eventView(event, "✅ Boss mondial lancé."));
      }
    }

    if (a === "tog" && LISTS[b]) {
      const row = await LISTS[b].update(c, { enabled: !(await rowOf(b, c)).enabled });
      await audit(`${b}.update`, b, row.id, row);
      return show(ui.detailView(b, row, row.enabled ? "✅ Activé." : "🚫 Désactivé."));
    }
    if (a === "del" && LISTS[b]) return show(ui.confirmDeleteView(b, await rowOf(b, c)));
    if (a === "delok" && LISTS[b]) {
      await content.deleteContent(b, c);
      await audit(`${b}.delete`, b, c, { id: c });
      return show(ui.listView(b, await LISTS[b].rows(), "✅ Supprimé."));
    }
    if (a === "rst" && b === "settings") {
      await content.resetSetting(c);
      await audit("setting.reset", "setting", c, { key: c });
      return show(ui.settingDetailView(c, false));
    }
    if (a === "evcancel") {
      await content.cancelWorldEvent(guildId);
      await audit("event.cancel", "worldEvent", null, {});
      return show(ui.eventView(null, "✅ Boss mondial annulé, aucune récompense versée."));
    }

    // ---- players ----
    if (a === "usr") return playerScreen(interaction.isUserSelectMenu() ? picked : b);
    if (a === "pa") {
      if (b === "level") return interaction.showModal(ui.simpleModal(`panel:pm:level:${c}`, "Niveau", "Nouveau niveau (supérieur à l'actuel)"));
      if (b === "gold") return interaction.showModal(ui.simpleModal(`panel:pm:gold:${c}`, "Or", "Montant (négatif pour retirer)"));
      if (b === "reset") {
        if (!hasAdminLevel(level, "PRINCIPAL_ADMIN")) { await reply("Le reset est réservé à l'Administrateur principal."); return; }
        return show(ui.resetConfirmView(c));
      }
      return show(ui.playerChoiceView(b, c));
    }
    if (a === "ps") {
      const ids = playerIds(c);
      if (b === "rank") { const r = await svc.setRank(ids, picked); await audit("player.rang", "player", c, r); return playerScreen(c, `✅ Rang : ${r.from} → ${r.to}.`); }
      if (b === "class") { const r = await svc.setClass(ids, picked); await audit("player.classe", "player", c, r); return playerScreen(c, `✅ Classe : ${r.to}.${r.skillsReset ? " Compétences réinitialisées." : ""}`); }
      if (b === "item") { const [id, qty] = picked.split("|"); const r = await svc.giveItem(ids, id, Number(qty)); await audit("player.objet", "player", c, r); return playerScreen(c, `✅ ${r.qty} × ${r.item} donné(s).`); }
      if (b === "gear") { if (!getGear(picked)) throw Object.assign(new Error("x"), { code: "INVALID_ITEM" }); return show(ui.rarityView(c, picked)); }
    }
    if (a === "pg") { const r = await svc.giveGear(playerIds(b), c, picked); await audit("player.equipement", "player", b, r); return playerScreen(b, `✅ ${r.piece} [${r.rarity}] donné.`); }
    if (a === "pm" && interaction.isModalSubmit()) {
      const [n] = ints(interaction.fields.getTextInputValue("value"), 1);
      if (b === "level") { const r = await svc.setLevel(playerIds(c), n); await audit("player.niveau", "player", c, r); return playerScreen(c, `✅ Niveau ${r.from} → ${r.to} (+${r.points} points).`); }
      if (b === "gold") { const r = await svc.addGold(playerIds(c), n); await audit("player.or", "player", c, { amount: n, gold: r.gold }); return playerScreen(c, `✅ Or : ${r.gold}.`); }
    }
    if (a === "resetok") {
      if (!hasAdminLevel(level, "PRINCIPAL_ADMIN")) { await reply("Le reset est réservé à l'Administrateur principal."); return; }
      const before = await svc.resetPlayer(playerIds(b));
      await audit("player.reset", "player", b, { snapshot: before });
      return show(ui.playersView(`✅ ${before.characterName} remis à zéro. L'ancien état est archivé dans le journal d'audit.`));
    }
    await reply("Action inconnue.");
  } catch (error) {
    if (ERRORS[error?.code]) { await reply(`❌ ${ERRORS[error.code]}`); return; }
    throw error;
  }
}
