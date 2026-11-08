import { randomBytes } from "node:crypto";
import { PARTY_MAX } from "../systems/party.js";

// shortcut: lobbies live in memory, so a bot restart dissolves open lobbies (nothing is lost: no fight has started).
// Upgrade to a table only if lobbies must survive restarts.
export const LOBBY_TTL_MS = 10 * 60 * 1000;
const lobbies = new Map();
const fail = (code) => Object.assign(new Error(code), { code });

export const lobbyId = (id, action) => `lobby:${id}:${action}`;
// Button ids come from the client: anything malformed returns null.
export function parseLobbyId(customId) {
  const m = /^lobby:([0-9a-f]{8}):(join|leave|start|cancel)$/.exec(String(customId));
  return m ? { id: m[1], action: m[2] } : null;
}

export function openLobby({ guildId, leaderId, dungeonId }, now = Date.now()) {
  const lobby = { id: randomBytes(4).toString("hex"), guildId, leaderId, dungeonId, members: [leaderId], expiresAt: now + LOBBY_TTL_MS };
  lobbies.set(lobby.id, lobby);
  return lobby;
}

export function getLobby(id, now = Date.now()) {
  const lobby = lobbies.get(id);
  if (lobby && lobby.expiresAt <= now) lobbies.delete(id);
  return lobbies.get(id) ?? null;
}

export function joinLobby(lobby, userId) {
  if (lobby.members.includes(userId)) throw fail("ALREADY_IN_LOBBY");
  if (lobby.members.length >= PARTY_MAX) throw fail("PARTY_FULL");
  lobby.members.push(userId);
}

export function leaveLobby(lobby, userId) {
  if (userId === lobby.leaderId) throw fail("LEADER_CANNOT_LEAVE");
  if (!lobby.members.includes(userId)) throw fail("NOT_IN_LOBBY");
  lobby.members = lobby.members.filter((m) => m !== userId);
}

export const closeLobby = (id) => lobbies.delete(id);
