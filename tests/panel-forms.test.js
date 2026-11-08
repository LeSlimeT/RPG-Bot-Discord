import test from "node:test";
import assert from "node:assert/strict";
import { ints, number, FORMS } from "../src/systems/panel-forms.js";
import { MIN_EVENT_MINUTES } from "../src/systems/world-event.js";

const code = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };

test("ints accepts separators and rejects anything that is not exactly n whole numbers", () => {
  assert.deepEqual(ints("12, 4;900", 3), [12, 4, 900]);
  for (const bad of ["12 4", "12 4 x", "1.5 2 3", "", null, "1 2 3 4"]) assert.equal(code(() => ints(bad, 3)), "INVALID_FORMAT", String(bad));
  assert.equal(number("0,25"), 0.25);
  for (const bad of ["", "abc", "Infinity", null]) assert.equal(code(() => number(bad)), "INVALID_FORMAT", String(bad));
});

test("world boss form parses, and a 5-minute boss is allowed", () => {
  assert.deepEqual(FORMS.event.parse({ name: "X", hp: "20000", minutes: "5" }), { name: "X", hp: 20000, minutes: 5 });
  assert.ok(MIN_EVENT_MINUTES <= 5);
});
