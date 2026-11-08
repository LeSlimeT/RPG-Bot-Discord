import test from "node:test";
import assert from "node:assert/strict";
import { BOT_NAME, BOT_VERSION, ADMIN_LEVEL_LABELS } from "../src/config/constants.js";
import { hasAdminLevel } from "../src/services/admin-permissions.js";

test("project identity is configured", () => {
  assert.equal(BOT_NAME, "SYSTEM");
  assert.equal(BOT_VERSION, "0.30.1");
});

test("admin hierarchy is ordered and denies insufficient access", () => {
  assert.equal(hasAdminLevel("PRINCIPAL_ADMIN", "RPG_ADMIN"), true);
  assert.equal(hasAdminLevel("RPG_ADMIN", "MODERATOR"), true);
  assert.equal(hasAdminLevel("MODERATOR", "RPG_ADMIN"), false);
  assert.equal(hasAdminLevel("NONE", "MODERATOR"), false);
});

test("admin levels have user-facing labels", () => {
  assert.ok(ADMIN_LEVEL_LABELS.PRINCIPAL_ADMIN);
  assert.ok(ADMIN_LEVEL_LABELS.RPG_ADMIN);
  assert.ok(ADMIN_LEVEL_LABELS.MODERATOR);
});
