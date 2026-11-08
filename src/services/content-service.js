import { prisma } from "./database.js";
import { setCustomMonsters } from "../data/monsters.js";
import { setCustomGear } from "../data/gear.js";
import { setCustomDungeons, getMonsterById } from "../data/dungeons.js";
import { SETTINGS, loadSettings, cleanSetting } from "../data/settings.js";
import { cleanMonster, cleanGear, cleanDungeon, newContentId } from "../systems/admin-content.js";

const fail = (code) => Object.assign(new Error(code), { code });

// Loads the administrator-created content into the in-memory catalogues. Called at startup and after every change.
export async function refreshContent() {
  const [monsters, gear, dungeons, settings] = await Promise.all([prisma.customMonster.findMany(), prisma.customGear.findMany(), prisma.customDungeon.findMany(), prisma.gameSetting.findMany()]);
  setCustomMonsters(monsters);
  setCustomGear(gear);
  setCustomDungeons(dungeons);
  loadSettings(settings);
}

export const listMonsters = () => prisma.customMonster.findMany({ orderBy: { createdAt: "asc" } });
export const listCustomGear = () => prisma.customGear.findMany({ orderBy: { createdAt: "asc" } });

export async function createMonster(input) {
  const row = await prisma.customMonster.create({ data: { id: newContentId(), ...cleanMonster(input) } });
  await refreshContent();
  return row;
}

// patch: only the given fields change; the merged result is validated as a whole. `enabled` hides or restores the monster.
export async function updateMonster(id, { enabled, ...patch }) {
  const old = await prisma.customMonster.findUnique({ where: { id: String(id) } });
  if (!old) throw fail("NOT_FOUND");
  const row = await prisma.customMonster.update({ where: { id: old.id }, data: { ...cleanMonster({ ...old, ...patch }), ...(enabled === undefined ? {} : { enabled }) } });
  await refreshContent();
  return row;
}

export async function createGear(input) {
  const row = await prisma.customGear.create({ data: { id: newContentId(), ...cleanGear(input) } });
  await refreshContent();
  return row;
}

export async function updateGear(id, { enabled, bonus, ...patch }) {
  const old = await prisma.customGear.findUnique({ where: { id: String(id) } });
  if (!old) throw fail("NOT_FOUND");
  const merged = { ...old, ...patch, bonus: { ...old.bonus, ...bonus } };
  const row = await prisma.customGear.update({ where: { id: old.id }, data: { ...cleanGear(merged), ...(enabled === undefined ? {} : { enabled }) } });
  await refreshContent();
  return row;
}

export const listDungeons = () => prisma.customDungeon.findMany({ orderBy: { createdAt: "asc" } });
const knows = (id) => Boolean(getMonsterById(id));

export async function createDungeon(input) {
  const row = await prisma.customDungeon.create({ data: { id: newContentId(), ...cleanDungeon(input, knows) } });
  await refreshContent();
  return row;
}

export async function updateDungeon(id, { enabled, ...patch }) {
  const old = await prisma.customDungeon.findUnique({ where: { id: String(id) } });
  if (!old) throw fail("NOT_FOUND");
  const row = await prisma.customDungeon.update({ where: { id: old.id }, data: { ...cleanDungeon({ ...old, ...patch }, knows), ...(enabled === undefined ? {} : { enabled }) } });
  await refreshContent();
  return row;
}

// Deleting is only allowed when nothing depends on the content any more; otherwise disable it instead.
export async function deleteContent(kind, id) {
  id = String(id);
  if (kind === "monster") {
    if (!await prisma.customMonster.findUnique({ where: { id } })) throw fail("NOT_FOUND");
    const used = (await prisma.customDungeon.findMany()).some((d) => d.boss === id || d.pool.includes(id)) || await prisma.combatSession.findFirst({ where: { monsterId: id, status: "ACTIVE" } });
    if (used) throw fail("IN_USE");
    await prisma.customMonster.delete({ where: { id } });
  } else if (kind === "gear") {
    if (!await prisma.customGear.findUnique({ where: { id } })) throw fail("NOT_FOUND");
    if (await prisma.gear.findFirst({ where: { gearId: id } })) throw fail("IN_USE");
    await prisma.customGear.delete({ where: { id } });
  } else {
    if (!await prisma.customDungeon.findUnique({ where: { id } })) throw fail("NOT_FOUND");
    if (await prisma.dungeonRun.findFirst({ where: { dungeonId: id, status: "ACTIVE" } })) throw fail("IN_USE");
    await prisma.customDungeon.delete({ where: { id } });
  }
  await refreshContent();
}

export async function changeSetting(key, value) {
  const v = cleanSetting(key, value);
  await prisma.gameSetting.upsert({ where: { key }, create: { key, value: v }, update: { value: v } });
  await refreshContent();
}
export async function resetSetting(key) {
  if (!Object.hasOwn(SETTINGS, key)) throw fail("UNKNOWN_SETTING");
  await prisma.gameSetting.deleteMany({ where: { key } });
  await refreshContent();
}

export const listSettings = async () => new Map((await prisma.gameSetting.findMany()).map((r) => [r.key, r.value]));

// Ends the server's active world boss without paying anyone (use it for a mistaken launch).
export async function cancelWorldEvent(guildId) {
  const { count } = await prisma.worldEvent.updateMany({ where: { guildId, status: "ACTIVE" }, data: { status: "CANCELLED" } });
  if (!count) throw fail("NO_EVENT");
}

export const activeEvent = (guildId) => prisma.worldEvent.findFirst({ where: { guildId, status: "ACTIVE" } });
