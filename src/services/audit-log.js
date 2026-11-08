import { prisma } from "./database.js";

export async function writeAuditLog({
  guildId, actor, action, targetType = null, targetId = null, details = undefined
}) {
  if (!guildId || !actor?.id || !action) {
    throw new TypeError("Audit log requires guildId, actor.id and action.");
  }

  return prisma.adminAuditLog.create({
    data: {
      guildId,
      actorId: actor.id,
      actorTag: actor.tag ?? actor.username ?? null,
      action,
      targetType,
      targetId,
      ...(details === undefined ? {} : { details })
    }
  });
}
