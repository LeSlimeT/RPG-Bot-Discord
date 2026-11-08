import test from "node:test";
import assert from "node:assert/strict";
import { openOffer, getOffer, takeOffer, parseTradeId, parseRef, tradeId, TRADE_TTL_MS } from "../src/systems/trade.js";
import { ITEMS, describeItem } from "../src/data/items.js";
import { priceOf } from "../src/systems/loot.js";

const base = { guildId: "g", sellerId: "a", buyerId: "b", kind: "item", refId: "HP_S", qty: 2, price: 10, label: "x" };

test("offers are validated, expire, and can be taken only once", () => {
  assert.throws(() => openOffer({ ...base, buyerId: "a" }), { code: "SELF_TRADE" });
  for (const price of [-1, 1.5, 1_000_001]) assert.throws(() => openOffer({ ...base, price }), { code: "INVALID_PRICE" });
  for (const qty of [0, 100, 1.5]) assert.throws(() => openOffer({ ...base, qty }), { code: "INVALID_QUANTITY" });
  assert.throws(() => openOffer({ ...base, kind: "gear", qty: 2 }), { code: "INVALID_QUANTITY" });
  const o = openOffer(base, 1000);
  assert.equal(getOffer(o.id, 1000 + TRADE_TTL_MS - 1).id, o.id);
  assert.equal(takeOffer(o.id, 1000).id, o.id);
  assert.equal(takeOffer(o.id, 1000), null, "second accept finds nothing");
  const e = openOffer(base, 0);
  assert.equal(getOffer(e.id, TRADE_TTL_MS), null, "expired");
});

test("button ids and object refs from the client are strictly parsed", () => {
  assert.deepEqual(parseTradeId(tradeId("0123abcd", "accept")), { id: "0123abcd", action: "accept" });
  for (const bad of ["trade:xyz:accept", "trade:0123abcd:steal", "lobby:0123abcd:accept", undefined]) assert.equal(parseTradeId(bad), null);
  assert.deepEqual(parseRef("gear:abc"), { kind: "gear", id: "abc" });
  for (const bad of ["potion:HP_S", "item:", "item:" + "x".repeat(70), null]) assert.equal(parseRef(bad), null);
});

test("the crystal is not for sale and describes itself", () => {
  assert.throws(() => priceOf("CRYSTAL_UP", 1), { code: "INVALID_ITEM" });
  assert.match(describeItem(ITEMS.CRYSTAL_UP), /15 %/);
});
