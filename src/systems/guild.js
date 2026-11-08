// Pure guild rules: names, size, and the weekly guild mission. No Discord, no database.
export const GUILD_MAX = 20;
export const CREATE_COST = 1000;
export const MISSION_KILLS_PER_MEMBER = 25;
export const MISSION_REWARD = 200; // gold paid to every member when the weekly mission is completed

const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} '_-]{1,18}[\p{L}\p{N}]$/u;
export const validName = (name) => typeof name === "string" && NAME_RE.test(name.trim());

// Monday (UTC) of the week of `date`, as YYYY-MM-DD: the mission resets every Monday at 00:00 UTC.
export function weekKey(date = new Date()) {
  const back = (date.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - back)).toISOString().slice(0, 10);
}

export const missionTarget = (members) => MISSION_KILLS_PER_MEMBER * Math.max(1, members);

// Progress counted for the current week only (a stale counter from a previous week is worth 0).
export function missionStatus(guild, members, now = new Date()) {
  const week = weekKey(now);
  const progress = guild.missionKey === week ? guild.missionProgress : 0;
  const target = missionTarget(members);
  return { progress: Math.min(progress, target), target, done: guild.missionPaidKey === week };
}
