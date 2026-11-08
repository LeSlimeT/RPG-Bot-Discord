import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../config/env.js";
import { prisma } from "../services/database.js";
import { logger } from "../services/logger.js";
import { getAdminLevel, hasAdminLevel } from "../services/admin-permissions.js";
import { writeAuditLog } from "../services/audit-log.js";
import * as svc from "../services/admin-player-service.js";
import * as content from "../services/content-service.js";
import { startEvent } from "../services/world-event-service.js";
import { SETTINGS, setting } from "../data/settings.js";
import { CLASS_DEFS, ADVANCED_CLASSES, MONARCHS } from "../data/classes.js";
import { ITEMS } from "../data/items.js";
import { allGear, RARITIES } from "../systems/gear.js";
import { SLOTS, SLOT_LABEL, tierDefaults } from "../data/gear.js";
import { RANK_ORDER } from "../data/monsters.js";
import { DUNGEON_RANKS } from "../systems/admin-content.js";
import { allMonsters, monsterDefaults, CLEAR_XP, STAT_LABEL } from "../systems/content-draft.js";
import { ERRORS } from "../systems/admin-errors.js";
import { playerApi } from "./player-api.js";
import { sign, verify, parseCookies, setCookie, isTrustedMutation } from "../systems/web-session.js";

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "public");
const FILES = { "/": ["player.html", "text/html; charset=utf-8"], "/player.js": ["player.js", "text/javascript; charset=utf-8"], "/admin": ["admin.html", "text/html; charset=utf-8"], "/app.js": ["app.js", "text/javascript; charset=utf-8"], "/app.css": ["app.css", "text/css; charset=utf-8"] };
const SESSION_MS = 8 * 3600_000, MAX_BODY = 20_000;
const LISTS = {
  monster: { rows: content.listMonsters, create: content.createMonster, update: content.updateMonster },
  gear: { rows: content.listCustomGear, create: content.createGear, update: content.updateGear },
  dungeon: { rows: content.listDungeons, create: content.createDungeon, update: content.updateDungeon }
};
const SNOWFLAKE = /^\d{5,25}$/, CONTENT_ID = /^c_[0-9a-f]{8}$/;
const levelCache = new Map(); // userId -> { level, until }: a role change reaches the dashboard within 30 s

const fail = (code, status = 400) => Object.assign(new Error(code), { code, status });
const json = (res, status, body) => { res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };

async function readBody(req) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > MAX_BODY) throw fail("TOO_LARGE", 413); chunks.push(c); }
  if (!chunks.length) return {};
  try { const b = JSON.parse(Buffer.concat(chunks).toString()); if (b && typeof b === "object" && !Array.isArray(b)) return b; } catch { /* falls through */ }
  throw fail("BAD_JSON");
}

export function startWeb(client) {
  if (!env.DISCORD_CLIENT_SECRET || !env.WEB_SESSION_SECRET || !env.WEB_BASE_URL) { logger.info("Web dashboard disabled (set DISCORD_CLIENT_SECRET in .env to enable it)"); return null; }
  const secret = env.WEB_SESSION_SECRET, base = env.WEB_BASE_URL.replace(/\/$/, ""), secure = base.startsWith("https:");
  const guildId = env.DISCORD_GUILD_ID;

  async function levelOf(userId) {
    const hit = levelCache.get(userId);
    if (hit && hit.until > Date.now()) return hit.level;
    const member = await (await client.guilds.fetch(guildId)).members.fetch(userId).catch(() => null);
    const level = await getAdminLevel(member, guildId);
    levelCache.set(userId, { level, until: Date.now() + 30_000 });
    return level;
  }

  async function oauth(code) {
    const token = await fetch("https://discord.com/api/oauth2/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, client_secret: env.DISCORD_CLIENT_SECRET, grant_type: "authorization_code", code, redirect_uri: `${base}/callback` }) });
    if (!token.ok) throw fail("OAUTH_FAILED", 401);
    const me = await fetch("https://discord.com/api/users/@me", { headers: { authorization: `Bearer ${(await token.json()).access_token}` } });
    if (!me.ok) throw fail("OAUTH_FAILED", 401);
    const u = await me.json();
    return { id: String(u.id), name: String(u.global_name ?? u.username).slice(0, 40), tag: String(u.username).slice(0, 40) };
  }

  const meta = () => ({
    ranks: RANK_ORDER, slots: SLOTS, dungeonRanks: DUNGEON_RANKS, rarities: Object.entries(RARITIES).map(([id, r]) => ({ id, name: r.label })),
    classes: [...Object.entries(CLASS_DEFS), ...Object.entries(ADVANCED_CLASSES), ...Object.entries(MONARCHS)].map(([id, c]) => ({ id, name: c.name })),
    items: Object.values(ITEMS).map((i) => ({ id: i.id, name: i.name })), gear: allGear().map((g) => ({ id: g.id, name: g.name })),
    monsters: allMonsters().map((m) => ({ id: m.id, name: m.name, level: m.level })), clearXp: CLEAR_XP, statLabels: STAT_LABEL, slotLabels: SLOT_LABEL
  });

  // Returns the JSON answer for an authenticated admin. `audit` records who did what, like /panel does.
  async function api(req, url, user, level) {
    const parts = url.pathname.split("/").slice(2), [a, b, c] = parts, method = req.method;
    const ids = (id) => { if (!SNOWFLAKE.test(id ?? "")) throw fail("NO_PLAYER", 404); return { guildId, discordUserId: id }; };
    const audit = (action, targetType, targetId, details) => writeAuditLog({ guildId, actor: { id: user.id, tag: `${user.tag} (web)` }, action, targetType, targetId, details });
    const input = method === "GET" || method === "DELETE" ? {} : await readBody(req);

    if (a === "me") return { user, level };
    if (a === "defaults") { // suggestions for the create forms: a monster's stats from its level, a piece's level and price from its tier
      const n = (k) => Number(url.searchParams.get(k));
      if (b === "monster" && Number.isInteger(n("level")) && n("level") >= 1 && n("level") <= 200) return monsterDefaults(n("level"));
      if (b === "gear" && SLOTS.includes(url.searchParams.get("slot")) && tierDefaults(url.searchParams.get("slot"), n("tier"))) return tierDefaults(url.searchParams.get("slot"), n("tier"));
      throw fail("INVALID_FORMAT");
    }
    if (a === "meta") return { ...meta(), settings: SETTINGS };

    if (LISTS[a]) {
      if (method === "GET") return LISTS[a].rows();
      if (method === "POST") { const row = await LISTS[a].create(input); await audit(`${a}.create`, a, row.id, row); return row; }
      if (!CONTENT_ID.test(b ?? "")) throw fail("NOT_FOUND", 404);
      if (method === "PUT") { const row = await LISTS[a].update(b, input); await audit(`${a}.update`, a, row.id, row); return row; }
      if (method === "DELETE") { await content.deleteContent(a, b); await audit(`${a}.delete`, a, b, { id: b }); return { ok: true }; }
    }

    if (a === "settings") {
      if (method === "GET") { const set = await content.listSettings(); return Object.entries(SETTINGS).map(([key, s]) => ({ key, ...s, value: setting(key), custom: set.has(key) })); }
      if (!Object.hasOwn(SETTINGS, b ?? "")) throw fail("UNKNOWN_SETTING");
      if (method === "PUT") { await content.changeSetting(b, input.value); await audit("setting.change", "setting", b, { key: b, value: input.value }); return { ok: true }; }
      if (method === "DELETE") { await content.resetSetting(b); await audit("setting.reset", "setting", b, { key: b }); return { ok: true }; }
    }

    if (a === "event") {
      if (method === "GET") return (await content.activeEvent(guildId)) ?? null;
      if (method === "POST") { const e = await startEvent({ guildId, name: input.name, hp: input.hp, minutes: input.minutes }); await audit("event.start", "worldEvent", e.id, { name: input.name, hp: input.hp, minutes: input.minutes }); return e; }
      if (method === "DELETE") { await content.cancelWorldEvent(guildId); await audit("event.cancel", "worldEvent", null, {}); return { ok: true }; }
    }

    if (a === "audit" && method === "GET") return prisma.adminAuditLog.findMany({ where: { guildId }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, actorTag: true, action: true, targetType: true, targetId: true, createdAt: true } });

    if (a === "players") {
      if (method === "GET" && !b) {
        const q = String(url.searchParams.get("q") ?? "").trim().slice(0, 40);
        const where = SNOWFLAKE.test(q) ? { guildId, discordUserId: q } : { guildId, ...(q ? { characterName: { contains: q, mode: "insensitive" } } : {}) };
        return prisma.player.findMany({ where, take: 25, orderBy: { level: "desc" }, select: { discordUserId: true, discordTag: true, characterName: true, level: true, rank: true, className: true } });
      }
      const pid = ids(b);
      if (method === "GET") return svc.getPlayerInfo(pid);
      if (method === "POST") {
        let r;
        if (c === "level") { r = await svc.setLevel(pid, input.level); await audit("player.niveau", "player", b, r); }
        else if (c === "rank") { r = await svc.setRank(pid, input.rank); await audit("player.rang", "player", b, r); }
        else if (c === "class") { r = await svc.setClass(pid, input.class); await audit("player.classe", "player", b, r); }
        else if (c === "gold") { r = await svc.addGold(pid, input.amount); await audit("player.or", "player", b, { amount: input.amount, gold: r.gold }); }
        else if (c === "item") { r = await svc.giveItem(pid, input.item, input.qty); await audit("player.objet", "player", b, r); }
        else if (c === "gear") { r = await svc.giveGear(pid, input.gear, input.rarity); await audit("player.equipement", "player", b, r); }
        else if (c === "reset") {
          if (!hasAdminLevel(level, "PRINCIPAL_ADMIN")) throw fail("FORBIDDEN", 403);
          if (input.confirm !== true) throw fail("INVALID_FORMAT");
          const before = await svc.resetPlayer(pid); await audit("player.reset", "player", b, { snapshot: before }); r = { name: before.characterName };
        } else throw fail("NOT_FOUND", 404);
        return r;
      }
    }
    throw fail("NOT_FOUND", 404);
  }

  const server = createServer(async (req, res) => {
    const headers = { "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY" };
    try {
      const url = new URL(req.url, base);
      const cookies = parseCookies(req.headers.cookie);
      const redirect = (to, extra = []) => { res.writeHead(302, { location: to, "set-cookie": extra, "cache-control": "no-store" }); res.end(); };

      if (req.method === "GET" && url.pathname === "/login") {
        const state = randomBytes(16).toString("hex");
        return redirect(`https://discord.com/oauth2/authorize?${new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, response_type: "code", redirect_uri: `${base}/callback`, scope: "identify", state })}`,
          [setCookie("st", sign({ state, exp: Date.now() + 600_000 }, secret), { maxAge: 600, secure })]);
      }
      if (req.method === "GET" && url.pathname === "/callback") {
        const st = verify(cookies.st, secret), code = url.searchParams.get("code");
        if (!st || !code || st.state !== url.searchParams.get("state")) { res.writeHead(400, { "content-type": "text/plain; charset=utf-8" }); return res.end("Connexion refusée : relance depuis le tableau de bord."); }
        const user = await oauth(code);
        return redirect("/", [setCookie("sid", sign({ ...user, exp: Date.now() + SESSION_MS }, secret), { maxAge: SESSION_MS / 1000, secure }), setCookie("st", "", { maxAge: 0, secure })]);
      }
      if (req.method === "GET" && FILES[url.pathname]) {
        const [file, type] = FILES[url.pathname];
        res.writeHead(200, { ...headers, "content-type": type, "cache-control": "no-cache" });
        return res.end(await readFile(join(PUBLIC, file)));
      }
      if (url.pathname.startsWith("/api/")) {
        const user = verify(cookies.sid, secret);
        if (!user) return json(res, 401, { error: "UNAUTHENTICATED" });
        if (req.method !== "GET" && !isTrustedMutation({ origin: req.headers.origin, contentType: req.headers["content-type"], requestedWith: req.headers["x-requested-with"] }, base)) return json(res, 403, { error: "BAD_ORIGIN" });
        if (url.pathname === "/api/logout" && req.method === "POST") { res.setHeader("set-cookie", setCookie("sid", "", { maxAge: 0, secure })); return json(res, 200, { ok: true }); }
        const level = await levelOf(user.id);
        if (url.pathname.startsWith("/api/p/") && req.method === "GET") return json(res, 200, await playerApi(guildId, user.id, url.pathname.slice(7), hasAdminLevel(level, "RPG_ADMIN")));
        if (!hasAdminLevel(level, "RPG_ADMIN")) return json(res, 403, { error: "FORBIDDEN", message: "Administrateur RPG requis." });
        return json(res, 200, await api(req, url, user, level));
      }
      res.writeHead(404, headers); res.end("Not found");
    } catch (error) {
      if (res.headersSent) return;
      const known = error?.code && (ERRORS[error.code] || error.status);
      if (!known) logger.error("Dashboard request failed", { path: req.url, error: error instanceof Error ? error.stack : String(error) });
      json(res, error?.status ?? (known ? 400 : 500), known ? { error: error.code, message: ERRORS[error.code] ?? error.code } : { error: "INTERNAL", message: "Erreur interne." });
    }
  });
  server.listen(env.WEB_PORT, () => logger.info("Admin dashboard listening", { port: env.WEB_PORT, base }));
  return server;
}
