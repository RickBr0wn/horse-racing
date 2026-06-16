# Plan: Horse Racing Party Game

## Context

A web app for groups (family, friends) to play a shared horse racing betting game together. One person acts as Host and controls the pace: generating a race, opening betting, and starting the race animation. Everyone else places bets with fake money (displayed in £), watches the animated race, and competes on a leaderboard across a fixed number of races. No real money is ever involved. Onboarding makes this explicit.

**Phase 1 scope (this plan):**
- Accounts (register/login, no persistent history yet)
- Host-controlled Games with a join code
- Fully simulated races (no external API): generated horse names, weighted random odds, weighted random outcome
- Each-way betting (one bet per Player per Race, min £10)
- Horizontal track animation with live commentary feed
- Auto-closing Betting Window (closes when all Players have bet or passed)
- Running leaderboard after every Race, plus on-demand
- Winner announcement with confetti at Game end

**Deferred to later phases:**
- Lifetime stats and full session history
- Multiple bet types (exacta, trifecta, etc.)
- Custom theming / branding

**Domain language:** See `CONTEXT.md` for canonical terms. See `docs/adr/` for architectural decisions.

---

## Stack

| Concern | Choice | Reason |
|---|---|---|
| Framework | Next.js App Router + TypeScript | Rick's preferred stack |
| Database | Neon (PostgreSQL via Vercel Marketplace) | Managed, serverless-friendly |
| ORM | Prisma | Works natively with Neon |
| Auth | NextAuth.js (credentials provider) | Simple email+password for Phase 1 |
| Real-time | Pusher Channels | Easiest WebSocket solution for Vercel; free tier covers 10 concurrent Players comfortably |
| Styling | Tailwind CSS | Fast, clean, no setup friction |

No external race data API. Races are fully simulated by the application (see ADR 0001).

---

## Database Schema (Prisma)

```prisma
model User {
  id           String          @id @default(cuid())
  email        String          @unique
  name         String
  passwordHash String
  createdAt    DateTime        @default(now())
  gamePlayers  GamePlayer[]
  hostedGames  Game[]
}

model Game {
  id             String       @id @default(cuid())
  code           String       @unique   // e.g. "XMAS42" — 6 uppercase alphanumeric
  hostId         String
  host           User         @relation(fields: [hostId], references: [id])
  status         GameStatus   @default(LOBBY)
  raceCount      Int          @default(6)
  startingMoney  Int          @default(1000)
  bailoutEnabled Boolean      @default(true)
  createdAt      DateTime     @default(now())
  players        GamePlayer[]
  races          Race[]
}

model GamePlayer {
  id           String   @id @default(cuid())
  gameId       String
  game         Game     @relation(fields: [gameId], references: [id])
  userId       String
  user         User     @relation(fields: [userId], references: [id])
  balance      Int      // starts at game.startingMoney
  joinedAt     DateTime @default(now())
  bets         Bet[]
}

model Race {
  id          String     @id @default(cuid())
  gameId      String
  game        Game       @relation(fields: [gameId], references: [id])
  raceNumber  Int
  horses      Json       // Array of { id, name, colour, odds: string, finishPosition: number }
  status      RaceStatus @default(PENDING)
  startedAt   DateTime?
  completedAt DateTime?
  bets        Bet[]
}

model Bet {
  id           String     @id @default(cuid())
  raceId       String
  race         Race       @relation(fields: [raceId], references: [id])
  gamePlayerId String
  player       GamePlayer @relation(fields: [gamePlayerId], references: [id])
  horseId      String
  stake        Int        // total each-way stake; split internally (half win, half place)
  winPayout    Int?       // null until settled
  placePayout  Int?       // null until settled
  passed       Boolean    @default(false)  // true if Player chose to skip this Race
  settled      Boolean    @default(false)
}

enum GameStatus { LOBBY ACTIVE COMPLETE }
enum RaceStatus { PENDING BETTING_OPEN BETTING_CLOSED RACING RESULTS COMPLETE }
```

---

## Page Structure

| Route | Who sees it | Purpose |
|---|---|---|
| `/` | Everyone | Landing: create or join a Game, or log in |
| `/auth/register` | New users | Register |
| `/auth/login` | Returning users | Login |
| `/game/new` | Host | Configure and create a Game, receive join code |
| `/game/join` | Players | Enter a join code |
| `/game/[code]` | All Players + Host | Single page, state-driven UI |

The `/game/[code]` page drives the entire experience. It subscribes to a Pusher channel and renders one panel at a time based on Game/Race state:

1. **Lobby panel**: who has joined (live list), Host sees "Start Game" button
2. **Betting panel**: race card with horse names and odds, each-way stake input, Pass option. Shows tick next to each Player's name as they bet (not the bet details). Auto-advances when all Players have bet or passed; Host can force-close.
3. **Race panel**: horizontal 8-lane track animation + live commentary feed. Shared screen optimised.
4. **Results panel**: finishing order, individual payouts, Balance changes
5. **Leaderboard panel**: all Players ranked by Balance with change from last Race. Host advances to next Race.
6. **Winner panel**: full-screen winner announcement with confetti, then transitions to final standings

Leaderboard is also accessible at any time via a persistent button overlay.

---

## Real-Time Events (Pusher)

Channel: `game-{code}`

| Event | Triggered by | Payload |
|---|---|---|
| `player-joined` | Server | `{ name, playerId }` |
| `game-started` | Host | `{ raceCount }` |
| `betting-opened` | Host | `{ race: { id, horses } }` |
| `player-bet` | Server | `{ playerId }` — tick only, no details |
| `betting-closed` | Server (auto) or Host override | — |
| `race-started` | Host | `{ animationData }` — pre-computed speeds so all clients animate identically |
| `race-completed` | Server | `{ results, payouts }` |
| `leaderboard-updated` | Server | `{ players: [{ name, balance, change }] }` |
| `game-ended` | Server (after final Race) | `{ finalStandings, winnerId }` |

---

## Race Simulation

Each Race is generated server-side at betting-open time:

1. Draw 8 names from the horse name pool (no repeats within the same Game where possible)
2. Assign each horse a colour for the track
3. Assign odds using weighted random tiers:
   - 1 favourite: 2/1 to 4/1
   - 2-3 contenders: 5/1 to 8/1
   - Remainder: 10/1 to 25/1
4. Determine finishing positions using a weighted random algorithm (inverse of odds = weight)
5. Store `finishPosition` on each horse in the `horses` JSON — revealed to clients only after `race-completed`

The `animationData` in `race-started` contains pre-computed per-horse speed curves so all clients render identically without needing to re-run the simulation.

---

## Payout Calculation

Always 8 runners. Place terms: top 3 pay at 1/4 win odds.

Each-way stake is split in half internally:
- Half on Win, half on Place

**Win half:** returned × decimal win odds if horse finishes 1st
**Place half:** returned × ((decimal odds - 1) / 4 + 1) if horse finishes 1st, 2nd, or 3rd

Example: £100 each-way stake on a horse at 8/1 (decimal 9.0)
- Win: £50 × 9.0 = £450 if wins
- Place: £50 × ((9.0 - 1) / 4 + 1) = £50 × 3.0 = £150 if places

Bailout: if a Player's Balance reaches £0 after settlement and `bailoutEnabled` is true, credit £50 automatically.

---

## Build Sequence

1. **Scaffold**: `create-next-app`, install Prisma, NextAuth, Pusher, Tailwind
2. **Database**: Neon provisioning via Vercel Marketplace, `prisma migrate dev`
3. **Auth**: Register and login pages with NextAuth credentials provider
4. **Game management**: Create Game (with config), generate join code, join flow, Lobby panel
5. **Race simulation engine**: horse name pool, odds generator, outcome algorithm
6. **Betting panel**: race card UI, each-way stake input, Pass, auto-close logic
7. **Pusher wiring**: all real-time events connected end-to-end
8. **Race animation**: 8-lane horizontal CSS track + commentary feed generator
9. **Payouts + Bailout**: settle Bets after Race, update Balance, apply Bailout if needed
10. **Leaderboard + Results**: results panel, leaderboard panel, persistent leaderboard button
11. **Game end**: winner announcement with confetti, final standings
12. **Host controls**: overlay panel for Host actions (open betting, force-close, start race, next race)
13. **Polish**: responsive layout (betting on mobile, race on shared screen), error states, onboarding copy

---

## Verification

- Register two browser sessions (Host + Player), create and join Game
- Host starts Game: Player sees Lobby transition
- Betting opens: Player sees race card, places each-way bet, tick appears on Host view
- Host closes betting early: betting locks for all Players
- Host starts race: both sessions see animation and commentary simultaneously
- Race completes: correct payouts applied, Balances updated, leaderboard shown
- Player goes to £0: Bailout of £50 credited (when enabled)
- After configured Race count: winner announcement with confetti, final standings
