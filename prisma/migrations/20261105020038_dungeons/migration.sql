-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('ACTIVE', 'CLEARED', 'FAILED', 'EXPIRED');

-- AlterEnum
ALTER TYPE "CombatKind" ADD VALUE 'DUNGEON';

-- AlterTable
ALTER TABLE "CombatSession" ADD COLUMN     "dungeonRunId" TEXT;

-- CreateTable
CREATE TABLE "DungeonRun" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "dungeonId" TEXT NOT NULL,
    "status" "RunStatus" NOT NULL DEFAULT 'ACTIVE',
    "rooms" JSONB NOT NULL,
    "roomIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DungeonRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DungeonRun_playerId_status_idx" ON "DungeonRun"("playerId", "status");

-- CreateIndex
CREATE INDEX "CombatSession_dungeonRunId_idx" ON "CombatSession"("dungeonRunId");

-- AddForeignKey
ALTER TABLE "CombatSession" ADD CONSTRAINT "CombatSession_dungeonRunId_fkey" FOREIGN KEY ("dungeonRunId") REFERENCES "DungeonRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DungeonRun" ADD CONSTRAINT "DungeonRun_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
