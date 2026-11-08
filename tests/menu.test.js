import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMenuId, menuId } from "../src/systems/menu.js";

test("menu ids round-trip", () => {
  assert.deepEqual(parseMenuId(menuId("home")), { action: "home", arg: null });
  assert.deepEqual(parseMenuId(menuId("gup", "clx123abc")), { action: "gup", arg: "clx123abc" });
  assert.deepEqual(parseMenuId(menuId("dso", "c_1a2b3c4d")), { action: "dso", arg: "c_1a2b3c4d" });
});

test("menu ids: unknown actions and malformed ids are rejected", () => {
  for (const bad of ["menu:", "menu:nope", "menu:home:", "menu:gup:a b", "menu:gup:" + "x".repeat(41), "panel:home", "menu:home:a:b", "menu:HOME", null, 42])
    assert.equal(parseMenuId(bad), null, String(bad));
});

import { parseShopId, parseQty } from "../src/systems/menu.js";
import { MAX_PURCHASE } from "../src/systems/loot.js";

test("shop ids and quantities are strict, max purchase is 10", () => {
  assert.equal(MAX_PURCHASE, 10);
  assert.deepEqual(parseShopId("shop:buy:10"), { kind: "buy", arg: "10" });
  assert.deepEqual(parseShopId("shop:qty:WEAPON"), { kind: "qty", arg: "WEAPON" });
  for (const bad of ["shop:buy", "shop:x:1", "shop:buy:a b", "shop:buy:1:2", null]) assert.equal(parseShopId(bad), null);
  assert.deepEqual([1, "10", 0, 11, "x", 2.5, undefined].map(parseQty), [1, 10, 1, 1, 1, 1, 1]);
});
