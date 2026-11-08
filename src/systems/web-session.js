// Pure helpers for the dashboard's signed-cookie session. No secret is ever stored server-side: a cookie is `<payload>.<hmac>`.
import { createHmac, timingSafeEqual } from "node:crypto";

const mac = (body, secret) => createHmac("sha256", secret).update(body).digest("base64url");

export function sign(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(body, secret)}`;
}

// Returns the payload, or null when the token is malformed, forged or expired (payload.exp is a ms timestamp).
export function verify(token, secret, now = Date.now()) {
  const [body, tag, extra] = String(token ?? "").split(".");
  if (!body || !tag || extra !== undefined) return null;
  const expected = Buffer.from(mac(body, secret)), given = Buffer.from(tag);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    return payload && typeof payload.exp === "number" && payload.exp > now ? payload : null;
  } catch { return null; }
}

// Hosting made simple: with only DISCORD_CLIENT_SECRET set, the dashboard starts on localhost and signs sessions with a key derived
// from the bot token (stable across restarts, never stored). WEB_SESSION_SECRET and WEB_BASE_URL override both when given.
export const derivedSecret = (botToken) => createHmac("sha256", botToken).update("system-web-session-v1").digest("hex");
export const defaultBaseUrl = (port) => `http://localhost:${port}`;

export function parseCookies(header) {
  const out = {};
  for (const part of String(header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export const setCookie = (name, value, { maxAge, secure }) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;

// A state-changing request must come from the dashboard itself: same Origin, JSON body, and our custom header.
export function isTrustedMutation({ origin, contentType, requestedWith }, baseUrl) {
  return origin === new URL(baseUrl).origin && /^application\/json\b/.test(contentType ?? "") && requestedWith === "dashboard";
}
