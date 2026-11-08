import { prisma } from "./database.js";

export function getTowerLeaderboard(guildId, limit = 10) {
  return prisma.player.findMany({
    where: { guildId, towerFloor: { gt: 0 } },
    orderBy: [{ towerFloor: "desc" }, { level: "desc" }, { createdAt: "asc" }],
    take: limit,
    select: { characterName: true, level: true, towerFloor: true }
  });
}
