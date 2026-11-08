// Serializable transactions can be refused by PostgreSQL when two players touch the same rows at the same moment
// (Prisma code P2034). The loser can simply run again from a fresh read, so retry a few times before failing.
export async function withRetry(run, attempts = 3) {
  for (let i = 1; ; i++) {
    try { return await run(); }
    catch (error) { if (error?.code !== "P2034" || i >= attempts) throw error; }
  }
}
