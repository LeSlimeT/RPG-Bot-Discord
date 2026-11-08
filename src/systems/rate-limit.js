// Pure sliding-window limiter, one window per key (a Discord user). No Discord, no database.
// shortcut: in memory and per process, fine for a single bot instance; use a shared store only if the bot is ever sharded.
export const RATE_MAX = 10; // interactions ...
export const RATE_WINDOW_MS = 10_000; // ... per user per 10 seconds (rapid combat clicking stays well under this)

export function createLimiter({ max = RATE_MAX, windowMs = RATE_WINDOW_MS } = {}) {
  const hits = new Map();
  return function hit(key, now = Date.now()) {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) { hits.set(key, recent); return { ok: false, retryAfterMs: windowMs - (now - recent[0]) }; }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] >= windowMs) hits.delete(k); // keep memory bounded
    return { ok: true, retryAfterMs: 0 };
  };
}
