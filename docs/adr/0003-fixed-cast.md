# ADR 0003: A Fixed Cast of 20 Characters

## Status
Accepted. Refines ADR 0002: the Stable is still 16 horses per Game, but they now come from a fixed cast.

## Decision
There are 20 characters (`src/lib/race/cast.ts`), each with a name, look, personality, joke line, and a **fixed Running Style and Stamina**. Each Game's Stable draws 16 of them. Characters whose art is ready are drawn first; the rest fall back to the SVG placeholder runner.

Favourite Going, ability and consistency are still rolled fresh for each Game.

The cast is spread so every Running Style and every Stamina has 6 or 7 characters, and every pairing of the two appears 2 or 3 times.

## Why
- Players get attached to characters they meet night after night ("Iron Duke always comes late"). That's the point of drawn characters.
- Fixing only Running Style and Stamina gives Players something to learn without making anyone a sure thing. Ability stays random, so a character's strength changes from night to night, and no cross-Game data model or ageing is needed (the reason ADR 0002 kept a permanent cast in the backlog).
- Drawing art-ready characters first means the game looks finished while the last horses are still being drawn.

## Alternatives considered
- **Fix everything (ability too):** strongest identity, but the same horse would win every Game. Rejected.
- **Fix nothing (the ADR 0002 model):** no attachment, and the art would be decoration.
- **Store the cast in the database:** not needed. `StableHorse.name` already links a Stable horse to its cast member, so there's no migration.

## Consequences
- `cast.test.ts` checks that no character wins much more or less than an even share over many simulated nights. It was 0.77x to 1.22x of an even share when written. The ADR 0002 balance targets in `stable.test.ts` still hold.
- Stables from before this change have names outside the cast. Lookups return null and the UI shows the placeholder.
- Adding art for a character needs no code change: `pnpm art` updates the manifest, and the draw prefers that character from then on.
