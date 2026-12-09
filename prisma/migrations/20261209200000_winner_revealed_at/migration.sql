-- AlterTable
ALTER TABLE "Game" ADD COLUMN "winnerRevealedAt" TIMESTAMP(3);

-- Games that finished before this column existed: treat their winner as
-- revealed, so a refresh shows the final standings instead of waiting forever.
UPDATE "Game" SET "winnerRevealedAt" = NOW() WHERE "status" = 'COMPLETE';
