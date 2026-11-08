import { PrismaClient } from "@prisma/client";
import { logger } from "./logger.js";
import { withRetry } from "./retry.js";

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === "development"
    ? [{ emit: "event", level: "error" }, { emit: "event", level: "warn" }]
    : [{ emit: "event", level: "error" }]
});

// Every transaction in the project goes through here: a refused serializable transaction is retried, not shown as an error.
const transaction = prisma.$transaction.bind(prisma);
prisma.$transaction = (run, options) => (typeof run === "function" ? withRetry(() => transaction(run, options)) : transaction(run, options));

prisma.$on("error", (event) => logger.error("Prisma error", { message: event.message }));
prisma.$on("warn", (event) => logger.warn("Prisma warning", { message: event.message }));

export async function checkDatabase() {
  await prisma.$queryRaw`SELECT 1`;
  return true;
}

export async function ensureGuild(guild) {
  return prisma.botGuild.upsert({
    where: { id: guild.id },
    create: { id: guild.id, name: guild.name },
    update: { name: guild.name }
  });
}

export async function disconnectDatabase() {
  await prisma.$disconnect();
}
