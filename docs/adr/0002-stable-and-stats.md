# ADR 0002: A Stable per Game, with Stats that Drive the Result

## Status
Accepted (numbers provisional until playtest #1). Refined by ADR 0003: the 16 horses now come from a fixed cast of 20.

## Decision
Each Game has a Stable of 16 horses, created when betting first opens. Every Race draws a Field of 8 from it, favouring horses that have run least, so each horse runs about three times a night and builds Form.

Each horse has visible stats (Running Style, Stamina, preferred Going) and hidden stats (ability, consistency). Each Race has a Going and a Distance. Strength on the day = ability + how well the Going suits + how well the Distance suits, then luck decides the rest.

The bookie prices from the same facts but underrates the Going and Distance. That gap is the edge a Player who reads the card can find.

The balance is "small edge" (preset B in the stable-stats prototype, PR #9):
- With 4 Players, a card reader wins the night about a third of the time. Pure luck would give a quarter.
- Favourites win about a third of Races.
- A 10/1 or longer shot wins about one Race in six.

All the numbers live in `TUNING` in `src/lib/race/stable.ts`.

## Alternatives considered
- **Mostly luck (preset A):** the stats are flavour only. Reading the card gains nothing, so the card deck would be decoration.
- **Big edge (preset C):** a card reader wins the night about half the time and a random picker about one night in nine. Rewarding for whoever studies, but it kills the "anyone can win" party feel.
- **Permanent cast across Games:** stronger attachment, but it needs a cross-Game data model and balancing as horses age. Kept in the backlog.
- **A fresh random Field per Race (the old model):** there is no reason to read anything and no Form, so Players never get attached to a horse.

## Consequences
- The finish order now comes from the stats, not from the odds alone. The Race Script is chosen to fit the card: closers mostly win from behind, front-runners mostly lead, and front-runners in the back half are the ones that lead early and fade.
- Hidden stats live only in the `StableHorse` table and must never be sent to a client. The Race JSON stores only visible stats and Form.
- Races created before this change have no stats. The UI and the race plan treat the stats as optional.
- The numbers should be retuned after playtest #1. The tests in `stable.test.ts` pin the balance targets, so a retune that breaks them is a deliberate decision.
