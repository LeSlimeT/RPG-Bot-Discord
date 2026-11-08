import { prisma } from "./database.js";
import { getClass } from "../data/classes.js";
import { derivePlayer } from "../systems/combat.js";
import { gearBonus } from "../systems/gear.js";
import { strikeDamage, cooldownLeft, rewardFor, MIN_EVENT_HP, MAX_EVENT_HP, MIN_EVENT_MINUTES, MAX_EVENT_MINUTES } from "../systems/world-event.js";
import { grantLootWith } from "./economy-service.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code, extra) => Object.assign(new Error(code), { code }, extra);
const SERIALIZABLE = { isolationLevel: "Serializable" };

// Ends an event exactly once (conditional status change) and pays every participant in the same transaction.
async function settle(tx, event, status) {
  const { count } = await tx.worldEvent.updateMany({ where: { id: event.id, status: "ACTIVE" }, data: { status } });
  if (!count) return null;
  const hits = await tx.worldEventHit.findMany({ where: { eventId: event.id }, include: { player: true } });
  const total = hits.reduce((s, h) => s + h.damage, 0);
  const paid = new Map();
  for (const h of hits) {
    const reward = rewardFor(h.damage, total, status === "DEFEATED");
    await grantLootWith(tx, h.playerId, { gold: reward.gold, items: reward.items });
    paid.set(h.playerId, reward);
  }
  return paid;
}

// The active event of a server, expired lazily: whoever looks first after the deadline closes it.
async function activeEvent(tx, guildId, now) {
  const event = await tx.worldEvent.findFirst({ where: { guildId, status: "ACTIVE" } });
  if (event && event.endsAt <= now) { await settle(tx, event, "EXPIRED"); return { expired: event }; }
  return { event };
}

export async function startEvent({ guildId, name, hp, minutes }, now = new Date()) {
  if (!Number.isInteger(hp) || hp < MIN_EVENT_HP || hp > MAX_EVENT_HP || !Number.isInteger(minutes) || minutes < MIN_EVENT_MINUTES || minutes > MAX_EVENT_MINUTES) throw fail("INVALID_EVENT");
  return prisma.$transaction(async (tx) => {
    if ((await activeEvent(tx, guildId, now)).event) throw fail("EVENT_RUNNING");
    return tx.worldEvent.create({ data: { guildId, name: String(name).trim().slice(0, 40), maxHp: hp, hp, endsAt: new Date(now.getTime() + minutes * 60000) } });
  }, SERIALIZABLE);
}

// One strike: no counter-attack, no HP cost. Damage is capped to the remaining HP so the total never exceeds the boss.
export async function strikeWorldBoss({ guildId, discordUserId }, now = new Date(), rng = Math.random) {
  return prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({ where: key(guildId, discordUserId), include: { gear: { where: { slot: { not: null } } } } });
    if (!player) throw fail("NO_PLAYER");
    const { event, expired } = await activeEvent(tx, guildId, now);
    if (!event) { if (expired) return { over: "EXPIRED", name: expired.name }; throw fail("NO_EVENT"); }
    const mine = await tx.worldEventHit.findUnique({ where: { eventId_playerId: { eventId: event.id, playerId: player.id } } });
    const wait = mine ? cooldownLeft(mine.lastHitAt, now) : 0;
    if (wait) throw fail("COOLDOWN", { waitMs: wait });
    const stats = derivePlayer(player, getClass(player.className)?.baseId, [], gearBonus(player.gear));
    const strike = strikeDamage(stats, rng);
    const damage = Math.min(strike.damage, event.hp);
    const hit = await tx.worldEvent.updateMany({ where: { id: event.id, status: "ACTIVE", hp: event.hp }, data: { hp: { decrement: damage } } });
    if (!hit.count) throw fail("STALE_EVENT");
    await tx.worldEventHit.upsert({
      where: { eventId_playerId: { eventId: event.id, playerId: player.id } },
      create: { eventId: event.id, playerId: player.id, damage, lastHitAt: now },
      update: { damage: { increment: damage }, lastHitAt: now }
    });
    const hp = event.hp - damage;
    const paid = hp <= 0 ? await settle(tx, event, "DEFEATED") : null;
    return { name: event.name, damage, crit: strike.crit, hp, maxHp: event.maxHp, defeated: hp <= 0, reward: paid?.get(player.id) ?? null };
  }, SERIALIZABLE);
}

export async function getWorldEvent({ guildId, discordUserId }, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({ where: key(guildId, discordUserId) });
    if (!player) throw fail("NO_PLAYER");
    const { event } = await activeEvent(tx, guildId, now);
    if (!event) return null;
    const top = await tx.worldEventHit.findMany({ where: { eventId: event.id }, orderBy: { damage: "desc" }, take: 5, include: { player: { select: { characterName: true } } } });
    const mine = await tx.worldEventHit.findUnique({ where: { eventId_playerId: { eventId: event.id, playerId: player.id } } });
    return { event, top: top.map((h) => ({ name: h.player.characterName, damage: h.damage })), myDamage: mine?.damage ?? 0, waitMs: mine ? cooldownLeft(mine.lastHitAt, now) : 0 };
  }, SERIALIZABLE);
}
