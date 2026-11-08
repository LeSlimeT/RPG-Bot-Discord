import test from "node:test";
import assert from "node:assert/strict";
import { derivePlayer } from "../src/systems/combat.js";
import { PARTY_MAX, scaleMonster, newPartyState, actorOf, resolvePartyTurn } from "../src/systems/party.js";
import { openLobby, getLobby, joinLobby, leaveLobby, closeLobby, parseLobbyId, lobbyId, LOBBY_TTL_MS } from "../src/services/lobby.js";

const base = { level: 1, strength: 5, agility: 5, intelligence: 5, vitality: 5, perception: 5, maxHp: 100, maxMp: 50 };
const stats = derivePlayer(base, "WARRIOR", []);
const monster = { id: "M", name: "Test", hp: 1000, attack: 20, defense: 0, xp: 10 };
const ids = ["a", "b", "c"];
const setup = (hp = monster.hp) => {
  const members = ids.map((id) => ({ id, stats }));
  const ctxs = Object.fromEntries(ids.map((id) => [id, { stats, monster, learned: [] }]));
  const state = newPartyState(members, { ...monster, hp });
  return { ctxs, names: { a: "A", b: "B", c: "C" }, state };
};
const rng = () => 0.5; // no crit (0.5 > 0.1), no dodge (0.5 > 0.025)

test("enemy HP scales with party size", () => {
  assert.equal(scaleMonster(monster, 1).hp, 1000);
  assert.equal(scaleMonster(monster, 4).hp, 3400);
  assert.equal(monster.hp, 1000);
});

test("the enemy acts once per round, after every standing member has acted", () => {
  const { ctxs, names, state } = setup();
  const play = (st, id) => resolvePartyTurn({ ctxs, names }, st, id, { type: "attack" }, rng);
  assert.equal(actorOf(state), "a");
  assert.throws(() => play(state, "b"), { code: "NOT_YOUR_TURN" });
  const r1 = play(state, "a");
  assert.equal(actorOf(r1.state), "b");
  assert.ok(r1.state.enemy.hp < state.enemy.hp);
  assert.ok(ids.every((id) => r1.state.members[id].hp === 100), "no retaliation yet");
  assert.throws(() => play(r1.state, "a"), { code: "NOT_YOUR_TURN" }, "a member cannot act twice in a round");
  const r2 = play(r1.state, "b");
  assert.ok(ids.every((id) => r2.state.members[id].hp === 100));
  const r3 = play(r2.state, "c");
  assert.equal(ids.filter((id) => r3.state.members[id].hp < 100).length, 1, "exactly one member is hit");
  assert.equal(r3.events.filter((e) => e.t === "enemy_hit").length, 1);
  assert.equal(actorOf(r3.state), "a", "a new round starts");
  assert.equal(state.members.a.hp, 100, "input state is not mutated");
});

test("a downed member is skipped; the party loses only when everyone is down", () => {
  const { ctxs, names, state } = setup();
  state.members.a.hp = 0;
  assert.equal(actorOf(state), "b");
  const r = resolvePartyTurn({ ctxs, names }, resolvePartyTurn({ ctxs, names }, state, "b", { type: "attack" }, rng).state, "c", { type: "attack" }, rng);
  assert.equal(actorOf(r.state), "b", "a, on the ground, is skipped");

  const last = setup();
  last.state.members = { a: { hp: 0, mp: 0, cd: {} }, b: { hp: 0, mp: 0, cd: {} }, c: { hp: 1, mp: 50, cd: {} } };
  const lost = resolvePartyTurn({ ctxs: last.ctxs, names: last.names }, last.state, "c", { type: "attack" }, rng);
  assert.equal(lost.outcome, "LOST");
  assert.ok(lost.log.some((l) => l.includes("à terre")));
});

test("a defending member keeps the guard until the enemy acts", () => {
  const { ctxs, names, state } = setup();
  const alone = { ...state, members: { a: state.members.a }, order: ["a"] };
  const guarded = resolvePartyTurn({ ctxs, names }, alone, "a", { type: "defend" }, rng);
  const plain = resolvePartyTurn({ ctxs, names }, alone, "a", { type: "attack" }, rng);
  assert.ok(100 - guarded.state.members.a.hp < 100 - plain.state.members.a.hp);
  assert.equal(guarded.state.members.a.stance, undefined);
});

test("killing the shared enemy wins for the whole party without retaliation", () => {
  const { ctxs, names, state } = setup(1);
  const r = resolvePartyTurn({ ctxs, names }, state, "a", { type: "attack" }, rng);
  assert.equal(r.outcome, "WON");
  assert.equal(r.state.members.a.hp, 100);
});

test("a new room starts at the first member still standing and keeps carried HP/MP", () => {
  const members = ids.map((id) => ({ id, stats }));
  const s = newPartyState(members, monster, { a: { hp: 0, mp: 5 }, b: { hp: 30, mp: 7 } });
  assert.equal(actorOf(s), "b");
  assert.deepEqual(s.members.b, { hp: 30, mp: 7, cd: {} });
  assert.deepEqual(s.members.c, { hp: 100, mp: 50, cd: {} });
});

test("lobby: join, capacity, leader rules, expiry and tamper-proof ids", () => {
  const lobby = openLobby({ guildId: "g", leaderId: "u0", dungeonId: "SLIME_CAVE" }, 1000);
  assert.deepEqual(lobby.members, ["u0"]);
  joinLobby(lobby, "u1");
  assert.throws(() => joinLobby(lobby, "u1"), { code: "ALREADY_IN_LOBBY" });
  joinLobby(lobby, "u2"); joinLobby(lobby, "u3");
  assert.equal(lobby.members.length, PARTY_MAX);
  assert.throws(() => joinLobby(lobby, "u4"), { code: "PARTY_FULL" });
  assert.throws(() => leaveLobby(lobby, "u0"), { code: "LEADER_CANNOT_LEAVE" });
  assert.throws(() => leaveLobby(lobby, "zz"), { code: "NOT_IN_LOBBY" });
  leaveLobby(lobby, "u3");
  assert.equal(lobby.members.length, 3);
  assert.equal(getLobby(lobby.id, 1000 + LOBBY_TTL_MS - 1), lobby);
  assert.equal(getLobby(lobby.id, 1000 + LOBBY_TTL_MS), null);
  const open = openLobby({ guildId: "g", leaderId: "u0", dungeonId: "SLIME_CAVE" });
  assert.deepEqual(parseLobbyId(lobbyId(open.id, "join")), { id: open.id, action: "join" });
  for (const bad of ["lobby:zz:join", `lobby:${open.id}:nope`, `lobby:${open.id}:join:x`, "combat:x:1:attack"]) assert.equal(parseLobbyId(bad), null);
  closeLobby(open.id);
  assert.equal(getLobby(open.id), null);
});
