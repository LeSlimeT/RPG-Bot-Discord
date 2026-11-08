-- AlterEnum
ALTER TYPE "CombatKind" ADD VALUE 'TOWER';

-- AlterTable
ALTER TABLE "Player" ADD COLUMN     "towerFloor" INTEGER NOT NULL DEFAULT 0;
