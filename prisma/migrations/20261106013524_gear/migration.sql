-- CreateTable
CREATE TABLE "Gear" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "gearId" TEXT NOT NULL,
    "rarity" TEXT NOT NULL,
    "upgrade" INTEGER NOT NULL DEFAULT 0,
    "slot" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Gear_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Gear_playerId_idx" ON "Gear"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "Gear_playerId_slot_key" ON "Gear"("playerId", "slot");

-- AddForeignKey
ALTER TABLE "Gear" ADD CONSTRAINT "Gear_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
