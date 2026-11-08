import { prisma } from "./database.js";
import { getClass } from "../data/classes.js";
import { derivePlayer } from "../systems/combat.js";
import { gearBonus } from "../systems/gear.js";
import { simulateDuel } from "../systems/duel.js";
import { isInRun } from "./combat-service.js";

const key = (guildId, discordUserId) => ({ guildId_discordUserId: { guildId, discordUserId } });
const fail = (code) => Object.assign(new Error(code), { code });
const SERIALIZABLE = { isolationLevel: "Serializable" };
const withGear = { gear: { where: { slot: { not: null } } } };

// Foundation duel: stats come from attributes and equipped gear (skills are not used yet). It is a friendly match:
// no HP, gold or items change hands, only the win / loss record.
export async function settleDuel(challenge) {
  const rows = await Promise.all([challenge.challengerId, challenge.targetId].map((id) => prisma.player.findUnique({ where: key(challenge.guildId, id), include: withGear })));
  if (rows.some((p) => !p)) throw fail("NO_PLAYER");
  if ((await Promise.all(rows.map((p) => isInRun(p.id)))).some(Boolean)) throw fail("IN_RUN");
  const fighters = rows.map((p) => ({ name: p.characterName, stats: derivePlayer(p, getClass(p.className)?.baseId, [], gearBonus(p.gear)) }));
  const result = simulateDuel(fighters);
  const [winner, loser] = [rows[result.winner], rows[1 - result.winner]];
  return prisma.$transaction(async (tx) => {
    const w = await tx.player.update({ where: { id: winner.id }, data: { pvpWins: { increment: 1 } } });
    const l = await tx.player.update({ where: { id: loser.id }, data: { pvpLosses: { increment: 1 } } });
    return { winner: { name: w.characterName, wins: w.pvpWins, losses: w.pvpLosses }, loser: { name: l.characterName, wins: l.pvpWins, losses: l.pvpLosses }, rounds: result.rounds };
  }, SERIALIZABLE);
}
