-- AlterTable
ALTER TABLE "Player" ADD COLUMN     "hunterGuildId" TEXT,
ADD COLUMN     "pvpLosses" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pvpWins" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "HunterGuild" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "missionKey" TEXT NOT NULL,
    "missionProgress" INTEGER NOT NULL DEFAULT 0,
    "missionPaidKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HunterGuild_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorldEvent" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "maxHp" INTEGER NOT NULL,
    "hp" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorldEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorldEventHit" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "damage" INTEGER NOT NULL DEFAULT 0,
    "lastHitAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorldEventHit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomMonster" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "hp" INTEGER NOT NULL,
    "attack" INTEGER NOT NULL,
    "defense" INTEGER NOT NULL,
    "xp" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomMonster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomGear" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "slot" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "requiredLevel" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "bonus" JSONB NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomGear_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomDungeon" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rank" TEXT NOT NULL,
    "requiredLevel" INTEGER NOT NULL,
    "rooms" INTEGER NOT NULL,
    "pool" JSONB NOT NULL,
    "boss" TEXT NOT NULL,
    "clearXp" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomDungeon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameSetting" (
    "key" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "HunterGuild_guildId_name_key" ON "HunterGuild"("guildId", "name");

-- CreateIndex
CREATE INDEX "WorldEvent_guildId_status_idx" ON "WorldEvent"("guildId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WorldEventHit_eventId_playerId_key" ON "WorldEventHit"("eventId", "playerId");

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_hunterGuildId_fkey" FOREIGN KEY ("hunterGuildId") REFERENCES "HunterGuild"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorldEventHit" ADD CONSTRAINT "WorldEventHit_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "WorldEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorldEventHit" ADD CONSTRAINT "WorldEventHit_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
