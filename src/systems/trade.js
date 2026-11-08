// Pure trade rules: open offers live in memory (like lobbies) and are settled by services/trade-service.js. No Discord, no database.
import { randomBytes } from "node:crypto";

// shortcut: offers live in memory, so a restart cancels open ones (nothing has moved yet). Upgrade to a table only if offers must survive restarts.
export const TRADE_TTL_MS = 5 * 60 * 1000;
export const MAX_TRADE_PRICE = 1_000_000;
export const MAX_TRADE_QTY = 99;
const offers = new Map();
const fail = (code) => Object.assign(new Error(code), { code });

export const tradeId = (id, action) => `trade:${id}:${action}`;
// Button ids come from the client: anything malformed returns null.
export function parseTradeId(customId) {
  const m = /^trade:([0-9a-f]{8}):(accept|decline)$/.exec(String(customId));
  return m ? { id: m[1], action: m[2] } : null;
}

// ref comes from autocomplete (client input): "item:<itemId>" or "gear:<pieceId>".
export function parseRef(ref) {
  const m = /^(item|gear):(.{1,64})$/.exec(String(ref));
  return m ? { kind: m[1], id: m[2] } : null;
}

export function openOffer({ guildId, sellerId, buyerId, kind, refId, qty, price, label }, now = Date.now()) {
  if (sellerId === buyerId) throw fail("SELF_TRADE");
  if (!Number.isInteger(price) || price < 0 || price > MAX_TRADE_PRICE) throw fail("INVALID_PRICE");
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_TRADE_QTY || (kind === "gear" && qty !== 1)) throw fail("INVALID_QUANTITY");
  const offer = { id: randomBytes(4).toString("hex"), guildId, sellerId, buyerId, kind, refId, qty, price, label, expiresAt: now + TRADE_TTL_MS };
  offers.set(offer.id, offer);
  return offer;
}

export function getOffer(id, now = Date.now()) {
  const offer = offers.get(id);
  if (offer && offer.expiresAt <= now) offers.delete(id);
  return offers.get(id) ?? null;
}

// Taking an offer out of the map first means a double click can only settle it once.
export const takeOffer = (id, now = Date.now()) => { const o = getOffer(id, now); if (o) offers.delete(id); return o; };
export const closeOffer = (id) => offers.delete(id);
