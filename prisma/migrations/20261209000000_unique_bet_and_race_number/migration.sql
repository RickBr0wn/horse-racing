-- One Bet (or Pass) per Player per Race, and one Race per number per Game.
-- Stops a double-tap creating duplicates.
-- If this fails, duplicates already exist: see the PR description for how to find them.

-- CreateIndex
CREATE UNIQUE INDEX "Bet_raceId_gamePlayerId_key" ON "Bet"("raceId", "gamePlayerId");

-- CreateIndex
CREATE UNIQUE INDEX "Race_gameId_raceNumber_key" ON "Race"("gameId", "raceNumber");
