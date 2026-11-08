-- CreateEnum
CREATE TYPE "SystemAdminLevel" AS ENUM ('MODERATOR', 'RPG_ADMIN', 'PRINCIPAL_ADMIN');

-- CreateEnum
CREATE TYPE "HunterRank" AS ENUM ('E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'NATIONAL', 'TRANSCENDENT');

-- CreateTable
CREATE TABLE "BotGuild" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotGuild_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminRoleAssignment" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "discordRoleId" TEXT NOT NULL,
    "level" "SystemAdminLevel" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminRoleAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuditLog" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorTag" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "discordUserId" TEXT NOT NULL,
    "discordTag" TEXT,
    "characterName" TEXT NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1,
    "experience" INTEGER NOT NULL DEFAULT 0,
    "rank" "HunterRank" NOT NULL DEFAULT 'E',
    "strength" INTEGER NOT NULL DEFAULT 5,
    "agility" INTEGER NOT NULL DEFAULT 5,
    "intelligence" INTEGER NOT NULL DEFAULT 5,
    "vitality" INTEGER NOT NULL DEFAULT 5,
    "perception" INTEGER NOT NULL DEFAULT 5,
    "maxHp" INTEGER NOT NULL DEFAULT 100,
    "currentHp" INTEGER NOT NULL DEFAULT 100,
    "maxMp" INTEGER NOT NULL DEFAULT 50,
    "currentMp" INTEGER NOT NULL DEFAULT 50,
    "className" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdminRoleAssignment_guildId_level_idx" ON "AdminRoleAssignment"("guildId", "level");

-- CreateIndex
CREATE UNIQUE INDEX "AdminRoleAssignment_guildId_discordRoleId_key" ON "AdminRoleAssignment"("guildId", "discordRoleId");

-- CreateIndex
CREATE INDEX "AdminAuditLog_guildId_createdAt_idx" ON "AdminAuditLog"("guildId", "createdAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_actorId_createdAt_idx" ON "AdminAuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "Player_guildId_rank_level_idx" ON "Player"("guildId", "rank", "level");

-- CreateIndex
CREATE INDEX "Player_guildId_experience_idx" ON "Player"("guildId", "experience");

-- CreateIndex
CREATE UNIQUE INDEX "Player_guildId_discordUserId_key" ON "Player"("guildId", "discordUserId");

-- AddForeignKey
ALTER TABLE "AdminRoleAssignment" ADD CONSTRAINT "AdminRoleAssignment_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "BotGuild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "BotGuild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "BotGuild"("id") ON DELETE CASCADE ON UPDATE CASCADE;
