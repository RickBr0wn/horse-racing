-- CreateTable
CREATE TABLE "StableHorse" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "runningStyle" TEXT NOT NULL,
    "stamina" TEXT NOT NULL,
    "preferredGoing" TEXT NOT NULL,
    "ability" DOUBLE PRECISION NOT NULL,
    "consistency" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "StableHorse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StableHorse_gameId_name_key" ON "StableHorse"("gameId", "name");

-- AddForeignKey
ALTER TABLE "StableHorse" ADD CONSTRAINT "StableHorse_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
