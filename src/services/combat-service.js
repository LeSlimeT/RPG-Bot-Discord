import { prisma } from "./database.js";
import { grantXpWith } from "./progression-service.js";
import { recordQuestEvent } from "./quest-service.js";
import { getClass, getSkillTree } from "../data/classes.js";
import { EXAMS, RANK_ORDER, getHuntMonster } from "../data/monsters.js";
import { getDungeon, getMonsterById } from "../data/dungeons.js";
import { derivePlayer, newCombatState, resolveTurn } from "../systems/combat.js";
import { generateRooms, nextRoom, applyRest, roomLabel } from "../systems/dungeon.js";
import { currentHpOf, currentMpOf } from "../systems/health.js";
import { gearBonus } from "../systems/gear.js";
import { rollLoot, describeLoot } from "../systems/loot.js";
import { grantLootWith } from "./economy-service.js";
import { POTIONS, potionAmount } from "../data/items.js";
import { MAX_FLOOR, towerMonster, parseTowerId } from "../systems/tower.js";
import { PARTY_MAX, PARTY_MIN, scaleMonster, newPartyState, resolvePartyTurn } from "../systems/party.js";

export const IDLE_LIMIT_MS = 15 * 60 * 1000;
// Dungeon and tower runs are shorter-lived: an idle player is ejected after 5 minutes.
export const RUN_IDLE_MS = 5 * 60 * 1000;
const isRun = (kind) => kind === "DUNGEON" || kind === "TOWER";
const idleLimitOf = (kind) => (isRun(kind) ? RUN_IDLE_MS : IDLE_LIMIT_MS);
// Skills and equipped gear both feed the combat stats.
const RUNNING = { includeDisabled: true }; // a run already started finishes even if its dungeon was disabled
const WITH_GEAR = { skills: true, gear: { where: { slot: { not: null } } } };
const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
const SERIALIZABLE = { isolationLevel: "Serializable" };

export function monsterOf(session) {
  if (session.kind === "HUNT") return getHuntMonster(session.monsterId, { includeDisabled: true });
  if (session.kind === "DUNGEON") return getMonsterById(session.monsterId);
  if (session.kind === "TOWER") return towerMonster(parseTowerId(session.monsterId));
  return EXAMS[session.targetRank].monster;
}

// Potions the player can drink in this fight (one button each, slot = index in POTIONS).
async function withPotions(tx, { guildId, discordUserId }, view) {
  if (!view || view.outcome || view.party || view.expired || view.left) return view;
  const rows = await tx.inventoryItem.findMany({ where: { player: { guildId, discordUserId }, quantity: { gt: 0 }, itemId: { in: POTIONS.map((i) => i.id) } } });
  view.potions = POTIONS.map((item, i) => ({ slot: i + 1, name: item.name, qty: rows.find((r) => r.itemId === item.id)?.quantity ?? 0 })).filter((p) => p.qty > 0);
  return view;
}

// Every mode starts from the shared HP pool and saves it back after each turn.
function startHp(player) {
  const hp = currentHpOf(player);
  if (hp < 1) throw fail("TOO_WOUNDED", { who: player.characterName });
  return hp;
}
const saveVitals = (tx, playerId, hp, mp) => tx.player.update({ where: { id: playerId }, data: { currentHp: Math.max(0, hp), hpAt: new Date(), currentMp: Math.max(0, mp), mpAt: new Date() } });

function buildContext(player, skillRows, monster) {
  const cls = getClass(player.className);
  const levels = Object.fromEntries(skillRows.map((r) => [r.skillId, r.level]));
  const learned = (cls ? getSkillTree(cls.id) : []).filter((s) => levels[s.id]).map((skill) => ({ skill, level: levels[skill.id] }));
  return { stats: derivePlayer(player, cls?.baseId, learned, gearBonus(player.gear)), monster, learned };
}

// One active fight per player. A fight idle for 15 minutes is expired, and so is any dungeon run it carried.
async function freeSlot(tx, playerId) {
  const active = await tx.combatSession.findFirst({ where: { playerId, status: "ACTIVE" } });
  if (active) {
    if (Date.now() - active.updatedAt.getTime() < idleLimitOf(active.kind)) throw fail("ALREADY_IN_COMBAT");
    await tx.combatSession.update({ where: { id: active.id }, data: { status: "EXPIRED" } });
  }
  await tx.dungeonRun.updateMany({ where: { playerId, status: "ACTIVE" }, data: { status: "EXPIRED" } });
  // Also busy when only a member (not the leader) of an active party run. shortcut: filtered in JS, active runs are few.
  const parties = await tx.combatSession.findMany({ where: { status: "ACTIVE", dungeonRun: { is: { status: "ACTIVE" } } }, include: { dungeonRun: true } });
  const joined = parties.find((c) => c.dungeonRun.party?.includes(playerId));
  if (joined) {
    if (Date.now() - joined.updatedAt.getTime() < RUN_IDLE_MS) throw fail("ALREADY_IN_COMBAT");
    await tx.combatSession.update({ where: { id: joined.id }, data: { status: "EXPIRED" } });
    await tx.dungeonRun.update({ where: { id: joined.dungeonRunId }, data: { status: "EXPIRED" } });
  }
}

// Hunts and exams start from the shared HP and MP pools and save what they leave.
export async function startFight({ guildId, discordUserId, kind, monsterId = null }) {
  return prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({ where: key(guildId, discordUserId), include: WITH_GEAR });
    if (!player) throw fail("NO_PLAYER");

    let monster, targetRank = null;
    if (kind === "HUNT") {
      monster = getHuntMonster(monsterId);
      if (!monster) throw fail("INVALID_MONSTER");
    } else {
      targetRank = RANK_ORDER[RANK_ORDER.indexOf(player.rank) + 1];
      const exam = EXAMS[targetRank];
      if (!exam) throw fail("NO_MORE_EXAMS");
      if (player.level < exam.requiredLevel) throw fail("EXAM_LEVEL_TOO_LOW", { requiredLevel: exam.requiredLevel, targetRank });
      monster = exam.monster;
    }

    await freeSlot(tx, player.id);
    const hp = startHp(player);
    const ctx = buildContext(player, player.skills, monster);
    const state = newCombatState(ctx.stats, monster, { hp, mp: currentMpOf(player) });
    const session = await tx.combatSession.create({
      data: { playerId: player.id, kind, monsterId: monster.id, targetRank, state }
    });
    return withPotions(tx, { guildId, discordUserId }, { sessionId: session.id, turn: 1, ...ctx, state, log: [], outcome: null, rewards: null, kind, targetRank });
  }, SERIALIZABLE);
}

// The fight message is private: if the player dismissed it, the entry command resumes the same fight instead of refusing.
// Returns null when there is nothing (or nothing resumable: party runs are public) to resume.
async function resumeSolo(tx, player, kind) {
  const s = await tx.combatSession.findFirst({ where: { playerId: player.id, status: "ACTIVE", kind }, include: { dungeonRun: true } });
  if (!s || s.dungeonRun?.party || Date.now() - s.updatedAt.getTime() >= idleLimitOf(s.kind)) return null;
  await tx.combatSession.update({ where: { id: s.id }, data: { updatedAt: new Date() } }); // restarts the idle clock
  const monster = monsterOf(s);
  const view = { sessionId: s.id, turn: s.turn, ...buildContext(player, player.skills, monster), state: s.state, log: ["↩️ Combat repris là où tu l'avais laissé."], outcome: null, rewards: null, kind: s.kind, targetRank: s.targetRank };
  if (kind === "TOWER") view.tower = towerInfo(monster);
  if (s.dungeonRun) view.dungeon = { name: getDungeon(s.dungeonRun.dungeonId, RUNNING).name, ...roomLabel(s.dungeonRun.rooms, s.dungeonRun.roomIndex) };
  return view;
}

// Tower: one fight per floor, always the player's next floor (towerFloor + 1). Defeat costs nothing.
export async function startTower({ guildId, discordUserId }) {
  return prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({ where: key(guildId, discordUserId), include: WITH_GEAR });
    if (!player) throw fail("NO_PLAYER");
    const floor = player.towerFloor + 1;
    if (floor > MAX_FLOOR) throw fail("TOWER_COMPLETE");
    const resumed = await resumeSolo(tx, player, "TOWER");
    if (resumed) return withPotions(tx, { guildId, discordUserId }, resumed);
    await freeSlot(tx, player.id);
    const hp = startHp(player);
    const monster = towerMonster(floor);
    const ctx = buildContext(player, player.skills, monster);
    const state = newCombatState(ctx.stats, monster, { hp, mp: currentMpOf(player) }); // no healing on entry: HP and MP are what the last fight left
    const session = await tx.combatSession.create({ data: { playerId: player.id, kind: "TOWER", monsterId: monster.id, state } });
    return withPotions(tx, { guildId, discordUserId }, { sessionId: session.id, turn: 1, ...ctx, state, log: [], outcome: null, rewards: null, kind: "TOWER", tower: towerInfo(monster) });
  }, SERIALIZABLE);
}
const towerInfo = (m) => ({ floor: m.floor, kind: m.kind, turnLimit: m.turnLimit ?? null });

// A dungeon run keeps HP/MP from room to room; the first room starts from the shared HP and MP pools.
export async function startDungeon({ guildId, discordUserId, dungeonId }) {
  return prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({ where: key(guildId, discordUserId), include: WITH_GEAR });
    if (!player) throw fail("NO_PLAYER");
    const dungeon = getDungeon(dungeonId);
    if (!dungeon) throw fail("INVALID_DUNGEON");
    if (player.level < dungeon.requiredLevel) throw fail("DUNGEON_LEVEL_TOO_LOW", { requiredLevel: dungeon.requiredLevel });

    const resumed = await resumeSolo(tx, player, "DUNGEON");
    if (resumed) return withPotions(tx, { guildId, discordUserId }, resumed);
    await freeSlot(tx, player.id);
    const rooms = generateRooms(dungeon);
    const run = await tx.dungeonRun.create({ data: { playerId: player.id, dungeonId: dungeon.id, rooms } });
    const monster = getMonsterById(rooms[0]);
    const ctx = buildContext(player, player.skills, monster);
    const state = newCombatState(ctx.stats, monster, { hp: startHp(player), mp: currentMpOf(player) });
    const session = await tx.combatSession.create({
      data: { playerId: player.id, kind: "DUNGEON", monsterId: monster.id, dungeonRunId: run.id, state }
    });
    return withPotions(tx, { guildId, discordUserId }, {
      sessionId: session.id, turn: 1, ...ctx, state, log: [], outcome: null, rewards: null, kind: "DUNGEON",
      dungeon: { name: dungeon.name, ...roomLabel(rooms, 0) }
    });
  }, SERIALIZABLE);
}

// Party run: 2 to 4 players, leader first. Same rooms as solo, one shared enemy with scaled HP.
export async function startPartyDungeon({ guildId, discordUserIds, dungeonId }) {
  const ids = [...new Set(discordUserIds)];
  if (ids.length < PARTY_MIN) throw fail("PARTY_TOO_SMALL");
  if (ids.length > PARTY_MAX) throw fail("PARTY_FULL");
  return prisma.$transaction(async (tx) => {
    const dungeon = getDungeon(dungeonId);
    if (!dungeon) throw fail("INVALID_DUNGEON");
    const rows = await tx.player.findMany({ where: { guildId, discordUserId: { in: ids } }, include: WITH_GEAR });
    const players = ids.map((id) => rows.find((p) => p.discordUserId === id));
    const missing = ids.find((id, i) => !players[i]);
    if (missing) throw fail("NO_PLAYER", { discordUserId: missing });
    const carry = {};
    for (const p of players) {
      if (p.level < dungeon.requiredLevel) throw fail("DUNGEON_LEVEL_TOO_LOW", { requiredLevel: dungeon.requiredLevel, who: p.characterName });
      try { await freeSlot(tx, p.id); } catch (e) { throw e.code === "ALREADY_IN_COMBAT" ? fail("ALREADY_IN_COMBAT", { who: p.characterName }) : e; }
      carry[p.id] = { hp: startHp(p), mp: currentMpOf(p) };
    }
    const rooms = generateRooms(dungeon);
    const run = await tx.dungeonRun.create({ data: { playerId: players[0].id, dungeonId: dungeon.id, rooms, party: players.map((p) => p.id) } });
    const monster = scaleMonster(getMonsterById(rooms[0]), players.length);
    const view = partyView({ players, monster, sessionId: null, turn: 1, run, state: null, log: [] });
    view.state = newPartyState(view.members, monster, carry);
    const session = await tx.combatSession.create({
      data: { playerId: players[0].id, kind: "DUNGEON", monsterId: rooms[0], dungeonRunId: run.id, state: view.state }
    });
    view.sessionId = session.id;
    return view;
  }, SERIALIZABLE);
}

// members: [{ id, name, discordUserId, stats, learned }] built against the (scaled) monster of the current room.
function partyView({ players, monster, sessionId, turn, run, state, log, outcome = null, rewards = null }) {
  const members = players.map((p) => ({ id: p.id, name: p.characterName, discordUserId: p.discordUserId, ...buildContext(p, p.skills, monster) }));
  return {
    party: true, sessionId, turn, members, monster, state, log, outcome, rewards, kind: "DUNGEON",
    dungeon: { name: getDungeon(run.dungeonId, RUNNING).name, ...roomLabel(run.rooms, run.roomIndex) }
  };
}

// Party branch of act(): any member may click, but only the member whose turn it is can act.
async function actParty(tx, session, { turn, guildId, discordUserId, action }) {
  const run = session.dungeonRun;
  const rows = await tx.player.findMany({ where: { id: { in: run.party } }, include: WITH_GEAR });
  const players = run.party.map((id) => rows.find((p) => p.id === id));
  const actor = players.find((p) => p?.guildId === guildId && p.discordUserId === discordUserId);
  if (!actor || players.includes(undefined)) throw fail("NOT_YOUR_FIGHT");
  if (session.status !== "ACTIVE") throw fail("FIGHT_OVER");
  if (session.turn !== turn) throw fail("STALE_TURN");
  if (Date.now() - session.updatedAt.getTime() >= RUN_IDLE_MS) {
    await tx.combatSession.update({ where: { id: session.id }, data: { status: "EXPIRED" } });
    await tx.dungeonRun.updateMany({ where: { id: run.id, status: "ACTIVE" }, data: { status: "EXPIRED" } });
    return { expired: true };
  }
  if (action.type === "leave") {
    if (actor.id !== run.playerId) throw fail("LEADER_ONLY");
    const left = await tx.combatSession.updateMany({ where: { id: session.id, status: "ACTIVE", turn }, data: { status: "EXPIRED" } });
    if (!left.count) throw fail("STALE_TURN");
    await tx.dungeonRun.updateMany({ where: { id: run.id, status: "ACTIVE" }, data: { status: "EXPIRED" } });
    return { left: true, kind: "DUNGEON" };
  }

  const size = players.length;
  const dungeon = getDungeon(run.dungeonId, RUNNING);
  const monster = scaleMonster(monsterOf(session), size);
  const view = partyView({ players, monster, sessionId: session.id, turn: turn + 1, run, state: null, log: [] });
  const ctxs = Object.fromEntries(view.members.map((m) => [m.id, m]));
  const names = Object.fromEntries(view.members.map((m) => [m.id, m.name]));
  const result = resolvePartyTurn({ ctxs, names }, session.state, actor.id, action); // throws coded errors, nothing is saved then

  const { count } = await tx.combatSession.updateMany({
    where: { id: session.id, status: "ACTIVE", turn },
    data: { state: result.state, turn: turn + 1, status: result.outcome ?? "ACTIVE" }
  });
  if (!count) throw fail("STALE_TURN");
  await tx.combatAction.create({
    data: { sessionId: session.id, turn, action: `${actor.id}:${action.type === "skill" ? `skill:${action.slot}` : action.type}`, log: result.log }
  });

  for (const [id, m] of Object.entries(result.state.members)) await saveVitals(tx, id, m.hp, m.mp);
  const log = [...result.log];
  Object.assign(view, { state: result.state, log, outcome: result.outcome });
  if (result.outcome === "LOST") await tx.dungeonRun.updateMany({ where: { id: run.id, status: "ACTIVE" }, data: { status: "FAILED" } });
  if (result.outcome !== "WON") return view;

  // Every member (also those on the ground) earns the room's XP and its kill; the boss adds the clear bonus.
  const finalRoom = view.dungeon.boss;
  const bonus = finalRoom ? dungeon.clearXp : 0;
  const amount = monster.xp + bonus;
  const grants = [];
  for (const p of players) {
    const grant = await grantXpWith(tx, { guildId, discordUserId: p.discordUserId, amount });
    await recordQuestEvent(tx, p.id, { kind: "KILL", monster });
    if (finalRoom) await recordQuestEvent(tx, p.id, { kind: "DUNGEON_CLEAR" });
    const loot = rollLoot({ xp: amount, boss: finalRoom, level: monster.level });
    await grantLootWith(tx, p.id, loot);
    grants.push({ name: p.characterName, level: grant.player.level, levelsGained: grant.levelsGained, pointsGained: grant.pointsGained, loot });
  }
  view.rewards = { xp: amount, bonus, dungeonCleared: finalRoom, members: grants };

  if (finalRoom) {
    await tx.dungeonRun.updateMany({ where: { id: run.id, status: "ACTIVE" }, data: { status: "CLEARED" } });
    return view;
  }

  // Next room: HP/MP carried over; the rest room revives members on the ground and heals everyone.
  const { index, rested } = nextRoom(run.rooms, run.roomIndex);
  const carry = {};
  for (const m of view.members) {
    const { hp, mp } = result.state.members[m.id];
    carry[m.id] = rested ? { hp: applyRest(hp, m.stats.maxHp), mp: m.stats.maxMp } : { hp, mp };
  }
  if (rested) for (const [id, c] of Object.entries(carry)) await saveVitals(tx, id, c.hp, c.mp);
  log.push(`✅ Salle vaincue : +${monster.xp} XP pour chaque membre.`);
  for (const g of grants) log.push(`${g.name} : ${describeLoot(g.loot).join(" • ")}`);
  if (rested) log.push("🏕️ Salle de repos : le groupe récupère, les membres à terre se relèvent.");
  const moved = await tx.dungeonRun.updateMany({ where: { id: run.id, status: "ACTIVE", roomIndex: run.roomIndex }, data: { roomIndex: index } });
  if (!moved.count) throw fail("STALE_TURN");
  const nextMonster = scaleMonster(getMonsterById(run.rooms[index]), size);
  const state = newPartyState(view.members, nextMonster, carry);
  const next = await tx.combatSession.create({
    data: { playerId: session.playerId, kind: "DUNGEON", monsterId: run.rooms[index], dungeonRunId: run.id, state }
  });
  const label = roomLabel(run.rooms, index);
  log.push(`➡️ Salle ${label.room}/${label.total}${label.boss ? " — **BOSS**" : ""} : ${nextMonster.name}.`);
  // members are rebuilt against the new monster so the view and its buttons match the next fight
  const nextView = partyView({ players, monster: nextMonster, sessionId: next.id, turn: 1, run: { ...run, roomIndex: index }, state, log });
  return nextView;
}

// Called at startup: time the bot spent offline must not count as idle time, so fights and runs left open resume where they were.
export const resumeAfterRestart = () => prisma.combatSession.updateMany({ where: { status: "ACTIVE" }, data: { updatedAt: new Date() } });

// True while the player is in a dungeon or tower run (as owner or as a party member).
export async function isInRun(playerId) {
  const sessions = await prisma.combatSession.findMany({
    where: { status: "ACTIVE", kind: { in: ["DUNGEON", "TOWER"] }, updatedAt: { gt: new Date(Date.now() - RUN_IDLE_MS) } },
    include: { dungeonRun: true }
  }); // shortcut: party membership filtered in JS, active runs are few
  return sessions.some((s) => s.playerId === playerId || s.dungeonRun?.party?.includes(playerId));
}

// Idle ejection: only if the session is still waiting on that very turn, so a late click always wins.
export async function expireIdle(sessionId, turn) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.combatSession.updateMany({ where: { id: sessionId, status: "ACTIVE", turn }, data: { status: "EXPIRED" } });
    if (!count) return false;
    const s = await tx.combatSession.findUnique({ where: { id: sessionId } });
    if (s?.dungeonRunId) await tx.dungeonRun.updateMany({ where: { id: s.dungeonRunId, status: "ACTIVE" }, data: { status: "EXPIRED" } });
    return true;
  });
}

// One action per turn: the session is only updated if it is still ACTIVE on the clicked turn,
// so double clicks, replays of old buttons and other players' clicks cannot act or re-claim rewards.
export async function act(args) {
  return prisma.$transaction(async (tx) => withPotions(tx, args, await actInner(tx, args)), SERIALIZABLE);
}

async function actInner(tx, { sessionId, turn, guildId, discordUserId, action }) {
  const session = await tx.combatSession.findUnique({
    where: { id: sessionId }, include: { player: { include: WITH_GEAR }, dungeonRun: true }
  });
  if (session?.dungeonRun?.party) return actParty(tx, session, { turn, guildId, discordUserId, action });
  if (!session || session.player.guildId !== guildId || session.player.discordUserId !== discordUserId) throw fail("NOT_YOUR_FIGHT");
  if (session.status !== "ACTIVE") throw fail("FIGHT_OVER");
  if (session.turn !== turn) throw fail("STALE_TURN");
  if (Date.now() - session.updatedAt.getTime() >= idleLimitOf(session.kind)) {
    await tx.combatSession.update({ where: { id: sessionId }, data: { status: "EXPIRED" } });
    if (session.dungeonRun) await tx.dungeonRun.updateMany({ where: { id: session.dungeonRun.id, status: "ACTIVE" }, data: { status: "EXPIRED" } });
    return { expired: true };
  }

  if (action.type === "leave") {
    const left = await tx.combatSession.updateMany({ where: { id: sessionId, status: "ACTIVE", turn }, data: { status: "EXPIRED" } });
    if (!left.count) throw fail("STALE_TURN");
    if (session.dungeonRun) await tx.dungeonRun.updateMany({ where: { id: session.dungeonRun.id, status: "ACTIVE" }, data: { status: "EXPIRED" } });
    return { left: true, kind: session.kind };
  }
  if (action.type === "potion") {
    const item = POTIONS[action.slot - 1];
    if (!item) throw fail("INVALID_ACTION");
    const used = await tx.inventoryItem.updateMany({ where: { playerId: session.player.id, itemId: item.id, quantity: { gt: 0 } }, data: { quantity: { decrement: 1 } } });
    if (!used.count) throw fail("NO_POTION");
    action = { type: "potion", amount: potionAmount(item, session.player.maxHp) }; // a full-HP refusal below rolls the whole transaction back, potion included
  }
  const monster = monsterOf(session);
  const ctx = buildContext(session.player, session.player.skills, monster);
  const result = resolveTurn(ctx, session.state, action); // throws coded errors, nothing is saved then
  if (!result.outcome && monster.turnLimit && turn >= monster.turnLimit) {
    result.outcome = "LOST";
    result.log.push("⏳ Temps écoulé : l'épreuve est échouée.");
  }

  const { count } = await tx.combatSession.updateMany({
    where: { id: sessionId, status: "ACTIVE", turn },
    data: { state: result.state, turn: turn + 1, status: result.outcome ?? "ACTIVE" }
  });
  if (!count) throw fail("STALE_TURN");
  // Saved every turn (not only at the end) so abandoning a losing fight does not undo the damage.
  await saveVitals(tx, session.player.id, result.state.player.hp, result.state.player.mp);
  await tx.combatAction.create({
    data: { sessionId, turn, action: action.type === "skill" ? `skill:${action.slot}` : action.type, log: result.log }
  });

  const run = session.dungeonRun;
  const dungeon = run ? getDungeon(run.dungeonId, RUNNING) : null;
  const log = [...result.log];
  const view = { sessionId, turn: turn + 1, ...ctx, state: result.state, log, outcome: result.outcome, rewards: null, kind: session.kind, targetRank: session.targetRank };
  if (run) view.dungeon = { name: dungeon.name, ...roomLabel(run.rooms, run.roomIndex) };
  if (session.kind === "TOWER") view.tower = towerInfo(monster);

  if (result.outcome === "LOST" && run) {
    await tx.dungeonRun.updateMany({ where: { id: run.id, status: "ACTIVE" }, data: { status: "FAILED" } });
  }
  if (result.outcome !== "WON") return view;

  const finalRoom = run ? view.dungeon.boss : false;
  const bonus = finalRoom ? dungeon.clearXp : 0;
  const grant = await grantXpWith(tx, { guildId, discordUserId, amount: monster.xp + bonus });
  view.rewards = { xp: monster.xp + bonus, bonus, level: grant.player.level, levelsGained: grant.levelsGained, pointsGained: grant.pointsGained, promotedTo: null, dungeonCleared: finalRoom };
  if (session.kind !== "RANK_EXAM") await recordQuestEvent(tx, session.player.id, { kind: "KILL", monster });
  const boss = session.kind === "RANK_EXAM" || finalRoom || (session.kind === "TOWER" && monster.kind !== "NORMAL");
  const loot = rollLoot({ xp: monster.xp + bonus, boss, level: monster.level });
  await grantLootWith(tx, session.player.id, loot);
  view.rewards.loot = loot;

  if (session.kind === "RANK_EXAM") {
    const previous = RANK_ORDER[RANK_ORDER.indexOf(session.targetRank) - 1];
    const promoted = await tx.player.updateMany({
      where: { id: session.player.id, rank: previous }, data: { rank: session.targetRank }
    });
    if (promoted.count) view.rewards.promotedTo = session.targetRank;
  }
  if (session.kind === "TOWER") {
    // Guarded by the previous floor: a replayed win can never skip floors or climb twice.
    const climbed = await tx.player.updateMany({ where: { id: session.player.id, towerFloor: monster.floor - 1 }, data: { towerFloor: monster.floor } });
    if (climbed.count) view.rewards.towerFloor = monster.floor;
    if (!climbed.count || monster.floor + 1 > MAX_FLOOR) return view;
    // Next floor right away: HP and MP carry over, nothing heals.
    const nextMonster = towerMonster(monster.floor + 1);
    const nctx = buildContext({ ...grant.player, gear: session.player.gear }, session.player.skills, nextMonster);
    const state = newCombatState(nctx.stats, nextMonster, { hp: result.state.player.hp, mp: result.state.player.mp });
    const next = await tx.combatSession.create({ data: { playerId: session.player.id, kind: "TOWER", monsterId: nextMonster.id, state } });
    log.push(`✅ Étage ${monster.floor} franchi : +${monster.xp} XP.`);
    if (grant.levelsGained) log.push(`⬆️ Niveau ${grant.player.level} atteint (+${grant.pointsGained} points à répartir).`);
    log.push(describeLoot(loot).join(" • "));
    log.push(`➡️ Étage ${nextMonster.floor} : ${nextMonster.name}.`);
    return { sessionId: next.id, turn: 1, ...nctx, state, log, outcome: null, rewards: null, kind: "TOWER", tower: towerInfo(nextMonster) };
  }
  if (!run) return view;

  if (finalRoom) {
    await tx.dungeonRun.updateMany({ where: { id: run.id, status: "ACTIVE" }, data: { status: "CLEARED" } });
    await recordQuestEvent(tx, session.player.id, { kind: "DUNGEON_CLEAR" });
    return view;
  }

  // Next room: same run, HP/MP carried over; the rest room (if crossed) heals and refills MP.
  const { index, rested } = nextRoom(run.rooms, run.roomIndex);
  let { hp, mp } = result.state.player;
  log.push(`✅ Salle vaincue : +${monster.xp} XP.`, describeLoot(loot).join(" • "));
  if (rested) {
    const healed = applyRest(hp, ctx.stats.maxHp);
    log.push(`🏕️ Salle de repos : +${healed - hp} HP, MP restaurés.`);
    hp = healed; mp = ctx.stats.maxMp;
    await saveVitals(tx, session.player.id, hp, mp);
  }
  const moved = await tx.dungeonRun.updateMany({ where: { id: run.id, status: "ACTIVE", roomIndex: run.roomIndex }, data: { roomIndex: index } });
  if (!moved.count) throw fail("STALE_TURN");
  const nextMonster = getMonsterById(run.rooms[index]);
  const state = newCombatState(ctx.stats, nextMonster, { hp, mp });
  const next = await tx.combatSession.create({
    data: { playerId: session.player.id, kind: "DUNGEON", monsterId: nextMonster.id, dungeonRunId: run.id, state }
  });
  const label = roomLabel(run.rooms, index);
  log.push(`➡️ Salle ${label.room}/${label.total}${label.boss ? " — **BOSS**" : ""} : ${nextMonster.name}.`);
  return { ...view, sessionId: next.id, turn: 1, monster: nextMonster, state, outcome: null, rewards: null, dungeon: { name: dungeon.name, ...label } };
}
