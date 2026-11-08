import { MAX_PURCHASE } from "./loot.js";

// Player menu ids: `menu:<action>` or `menu:<action>:<arg>`. Everything comes from the client, so anything unknown returns null.
export const MENU_ACTIONS = Object.freeze(new Set([
  "home", "shop", "gear", "gpick", "geq", "gun", "gup", "guc", "gsl", // gear page and its actions on one piece
  "quests", "claim", "tower", "climb", "top", "dungeons", "dpick", "dso", "dgr", "hunts", "hpick", "inv", "use", "skills", "learn", "profile", "ppick", "pone", "pfive", "pall"
]));
export const MENU_ARG = /^[A-Za-z0-9_-]{1,40}$/;

export const menuId = (action, arg) => (arg ? `menu:${action}:${arg}` : `menu:${action}`);
export function parseMenuId(customId) {
  const m = /^menu:([a-z]{2,9})(?::([A-Za-z0-9_-]{1,40}))?$/.exec(String(customId));
  return m && MENU_ACTIONS.has(m[1]) ? { action: m[1], arg: m[2] ?? null } : null;
}

// "shop:<kind>:<arg>" -> { kind, arg } for the three shop menus; null for anything else.
export const parseShopId = (id) => { const m = /^shop:(buy|cat|qty):([A-Z0-9]{1,12})$/.exec(String(id)); return m ? { kind: m[1], arg: m[2] } : null; };
export const parseQty = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= MAX_PURCHASE ? n : 1; };
