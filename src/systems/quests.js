import { RANK_ORDER } from "../data/monsters.js";
import { getClass } from "../data/classes.js";

// Pure quest rules: no database, no Discord. All dates are UTC.
const STATE_KINDS = new Set(["LEVEL", "RANK", "AWAKENED", "EVOLVED"]);
export const isEventKind = (kind) => !STATE_KINDS.has(kind);

export const utcDayKey = (date = new Date()) => date.toISOString().slice(0, 10);
export const nextResetAt = (date = new Date()) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1));
export const periodKeyFor = (quest, date = new Date()) => (quest.type === "DAILY" ? utcDayKey(date) : "once");

export function matchesEvent(objective, event) {
  if (objective.kind !== event.kind) return false;
  if (objective.kind === "KILL") {
    if (objective.monsterId && objective.monsterId !== event.monster.id) return false;
    if (objective.minMonsterLevel && event.monster.level < objective.minMonsterLevel) return false;
  }
  return true;
}

export function objectiveTarget(o) {
  if (o.kind === "LEVEL") return o.level;
  if (o.kind === "RANK") return RANK_ORDER.indexOf(o.rank);
  return STATE_KINDS.has(o.kind) ? 1 : o.target;
}

function currentProgress(o, player, row) {
  if (o.kind === "LEVEL") return player.level;
  if (o.kind === "RANK") return RANK_ORDER.indexOf(player.rank);
  if (o.kind === "AWAKENED") return player.className ? 1 : 0;
  if (o.kind === "EVOLVED") return getClass(player.className)?.tier >= 2 ? 1 : 0;
  return row?.progress ?? 0;
}

// rows: PlayerQuest rows for today's daily period and the "once" period.
// extraClaimed: quest ids treated as already claimed (used to plan chained claims).
export function evaluateBoard(quests, { player, rows, now = new Date(), extraClaimed = new Set() }) {
  let previousMainClaimed = true;
  return quests.map((quest) => {
    const row = rows.find((r) => r.questId === quest.id && r.periodKey === periodKeyFor(quest, now));
    const target = objectiveTarget(quest.objective);
    const progress = Math.min(currentProgress(quest.objective, player, row), target);
    const claimed = Boolean(row?.claimedAt) || extraClaimed.has(quest.id);
    const done = progress >= target;
    let available = player.level >= (quest.minLevel ?? 1);
    if (quest.type === "MAIN") { available = available && previousMainClaimed; previousMainClaimed = claimed; }
    if (quest.hidden && progress === 0) available = false;
    return {
      quest, progress, target, done, claimed,
      claimable: available && done && !claimed,
      visible: available && (quest.type === "DAILY" || !claimed)
    };
  });
}

// Every quest claimable right now, in order, including main-chain quests unlocked by an earlier claim.
export function planClaims(quests, ctx) {
  const taken = [];
  for (;;) {
    const next = evaluateBoard(quests, { ...ctx, extraClaimed: new Set(taken.map((q) => q.id)) }).find((e) => e.claimable);
    if (!next) return taken;
    taken.push(next.quest);
  }
}
