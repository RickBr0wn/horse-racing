@AGENTS.md

# Horse Racing Party Game

A multiplayer horse racing betting game for groups. Players bet fake money (£) on simulated races, controlled by a Host, and compete on a leaderboard across a fixed number of races.

## Domain language

Read `CONTEXT.md` before writing any code. Use the canonical terms there (Game, Host, Player, Balance, Race, Bet, Stake, Field, Betting Window, Bailout, Leaderboard). Do not use synonyms like "session", "room", "user" (in domain contexts), or "wager".

Read `docs/adr/` for architectural decisions that must not be revisited without a new ADR.

Read `docs/ROADMAP.md` for current priorities and the order of work. Tick items and add PR numbers there as milestones land. `PLAN.md` is the original Phase 1 plan; the roadmap supersedes its build sequence.

## Stack

- **Framework**: Next.js App Router, TypeScript
- **Database**: Neon (PostgreSQL), Prisma ORM
- **Auth**: NextAuth.js, credentials provider
- **Real-time**: Pusher Channels
- **Styling**: Tailwind CSS

## Key rules

- No external race data API. Races are fully simulated. See `docs/adr/0001-simulated-races.md`.
- Each-way betting only (one bet per Player per Race). No separate win/place bet types.
- Finishing positions are stored in the `horses` JSON on the Race, but must never be sent to the client while the Betting Window is open. They are first sent at `race-started` (as `finishOrder`, so every screen can rebuild the race animation), which is only possible after betting has closed.
- All real-time state flows through Pusher. Do not poll the database from the client for game state.
- Balance is always stored as an integer (pence). Display as £ by dividing by 100.

## Dev commands

```bash
pnpm dev          # start dev server
pnpm db:migrate   # run prisma migrate dev
pnpm db:studio    # open Prisma Studio
pnpm lint         # eslint
pnpm typecheck    # route types + tsc
pnpm test         # vitest (test:coverage for a report)
pnpm e2e          # playwright, local only: uses the dev database and Pusher
```
