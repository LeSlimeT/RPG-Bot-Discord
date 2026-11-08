import test from "node:test";
import assert from "node:assert/strict";
import { sign, verify, parseCookies, isTrustedMutation, derivedSecret, defaultBaseUrl } from "../src/systems/web-session.js";

const S = "x".repeat(32);
test("session token round-trips and expires", () => {
  const t = sign({ id: "1", exp: 2000 }, S);
  assert.equal(verify(t, S, 1000).id, "1");
  assert.equal(verify(t, S, 2000), null);
});
test("forged, tampered and malformed tokens are rejected", () => {
  const t = sign({ id: "1", exp: 9e15 }, S);
  const [body, tag] = t.split(".");
  const evil = Buffer.from(JSON.stringify({ id: "2", exp: 9e15 })).toString("base64url");
  for (const bad of [verify(t, "y".repeat(32)), verify(`${evil}.${tag}`, S), verify(`${body}.`, S), verify(`${t}.x`, S), verify("", S), verify(undefined, S), verify("a.b", S)]) assert.equal(bad, null);
});
test("cookies parse", () => assert.deepEqual(parseCookies("a=1; sid=x.y; bad"), { a: "1", sid: "x.y" }));
test("mutations need same origin, JSON and the custom header", () => {
  const ok = { origin: "http://localhost:3000", contentType: "application/json", requestedWith: "dashboard" };
  assert.equal(isTrustedMutation(ok, "http://localhost:3000"), true);
  for (const k of Object.keys(ok)) assert.equal(isTrustedMutation({ ...ok, [k]: "nope" }, "http://localhost:3000"), false, k);
  assert.equal(isTrustedMutation({ ...ok, origin: undefined }, "http://localhost:3000"), false);
});

test("the default session key is stable, secret-dependent and long enough, and the default address is local", () => {
  assert.equal(derivedSecret("token-a"), derivedSecret("token-a"));
  assert.notEqual(derivedSecret("token-a"), derivedSecret("token-b"));
  assert.ok(derivedSecret("token-a").length >= 32);
  assert.equal(defaultBaseUrl(3000), "http://localhost:3000");
  assert.equal(verify(sign({ id: "1", exp: 9e15 }, derivedSecret("t")), derivedSecret("t")).id, "1");
});
