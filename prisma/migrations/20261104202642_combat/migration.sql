-- CreateEnum
CREATE TYPE "CombatKind" AS ENUM ('HUNT', 'RANK_EXAM');

-- CreateEnum
CREATE TYPE "CombatStatus" AS ENUM ('ACTIVE', 'WON', 'LOST', 'EXPIRED');

-- CreateTable
CREATE TABLE "CombatSession" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "kind" "CombatKind" NOT NULL,
    "monsterId" TEXT NOT NULL,
    "targetRank" "HunterRank",
    "status" "CombatStatus" NOT NULL DEFAULT 'ACTIVE',
    "turn" INTEGER NOT NULL DEFAULT 1,
    "state" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CombatSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CombatAction" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "turn" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "log" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CombatAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CombatSession_playerId_status_idx" ON "CombatSession"("playerId", "status");

-- CreateIndex
CREATE INDEX "CombatAction_sessionId_turn_idx" ON "CombatAction"("sessionId", "turn");

-- AddForeignKey
ALTER TABLE "CombatSession" ADD CONSTRAINT "CombatSession_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CombatAction" ADD CONSTRAINT "CombatAction_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "CombatSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
