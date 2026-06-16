# Plan: Horse Racing Party Game

## Context

A web app for groups (family, friends) to play a shared horse racing betting game together. One person acts as host and controls the pace: setting up races, opening betting, and starting the race animation. Everyone else places bets with fake money, watches the animated race, and competes on a leaderboard across a session of races. No real money is ever involved.

**Phase 1 scope (this plan):**
- Accounts (register/login, no persistent history yet)
- Host-controlled game sessions with a memorable room code
- Server-generated races with customisable horse names
- Win + Place betting
- Animated race on screen (CSS-based, outcome driven by server-side weighted random draw)
- Running leaderboard across races

**Deferred to later phases:**
- Lifetime stats and full session history
- Multiple bet types (exacta, trifecta, etc.)
- Custom theming / branding

---

## Stack

| Concern | Choice | Reason |
|---|---|---|
| Framework | Next.js App Router + TypeScript | Rick's preferred stack |
| Database | Neon (PostgreSQL via Vercel Marketplace) | Managed, serverless-friendly |
| ORM | Prisma | Works natively with Neon |
| Auth | NextAuth.js (credentials provider) | Simple email+password for Phase 1 |
| Real-time | Pusher Channels | Easiest WebSocket solution for Vercel; free tier covers 10 concurrent players comfortably |
| Race generation | In-repo horse dataset (`data/horses.json`) + seeded weighted random | No external dependency; fully offline; host can rename horses |
| Room codes | friendly-words-api (`friendly-words-api.netlify.app`) | Memorable word-pair codes (e.g. `BRAVE-MOUNTAIN`); owned by Rick; no auth required |
| Styling | Tailwind CSS | Fast, clean, no setup friction |

---

## Database Schema (Prisma)

```prisma
model User {
  id           String          @id @default(cuid())
  email        String          @unique
  name         String
  passwordHash String
  createdAt    DateTime        @default(now())
  sessions     SessionPlayer[]
  hostedGames  GameSession[]
}

model GameSession {
  id             String          @id @default(cuid())
  code           String          @unique  // e.g. "BRAVE-MOUNTAIN"
  hostId         String
  host           User            @relation(fields: [hostId], references: [id])
  status         SessionStatus   @default(LOBBY)
  startingMoney  Int             @default(1000)
  createdAt      DateTime        @default(now())
  players        SessionPlayer[]
  races          Race[]
}

model SessionPlayer {
  id            String      @id @default(cuid())
  sessionId     String
  session       GameSession @relation(fields: [sessionId], references: [id])
  userId        String
  user          User        @relation(fields: [userId], references: [id])
  currentMoney  Int         // initialised from GameSession.startingMoney on join
  joinedAt      DateTime    @default(now())
  bets          Bet[]
}

model Race {
  id          String      @id @default(cuid())
  sessionId   String
  session     GameSession @relation(fields: [sessionId], references: [id])
  raceNumber  Int
  raceName    String
  venue       String
  status      RaceStatus  @default(LOADING)
  startedAt   DateTime?
  completedAt DateTime?
  horses      Horse[]
  bets        Bet[]
}

model Horse {
  id             String  @id @default(cuid())
  raceId         String
  race           Race    @relation(fields: [raceId], references: [id])
  name           String
  number         Int
  colour         String?
  odds           Float   // decimal odds e.g. 4.5
  finishPosition Int?    // null until race completes; never sent to clients before race-completed
  bets           Bet[]
}

model Bet {
  id              String        @id @default(cuid())
  raceId          String
  race            Race          @relation(fields: [raceId], references: [id])
  sessionPlayerId String
  player          SessionPlayer @relation(fields: [sessionPlayerId], references: [id])
  horseId         String
  horse           Horse         @relation(fields: [horseId], references: [id])
  betType         BetType       // WIN or PLACE
  amount          Int
  payout          Int?          // null until settled
  settled         Boolean       @default(false)
}

enum SessionStatus { LOBBY ACTIVE COMPLETE }
enum RaceStatus    { LOADING BETTING_OPEN BETTING_CLOSED RACING RESULTS COMPLETE }
enum BetType       { WIN PLACE }
```

---

## Page Structure

| Route | Who sees it | Purpose |
|---|---|---|
| `/` | Everyone | Landing: login / register / join or create game |
| `/auth/register` | New users | Register |
| `/auth/login` | Returning users | Login |
| `/game/new` | Host | Create a session, see the generated room code |
| `/game/join` | Players | Enter a room code to join |
| `/game/[code]` | All players + host | Single page, renders different UI based on current game state |

The `/game/[code]` page is the heart of the app. It listens on a Pusher channel and renders one of several "panels" depending on the session's current state:

1. **Lobby panel**: shows who has joined, host sees a "Start Game" button
2. **Race setup panel**: host picks number of runners (5–10), optionally renames horses, then loads the race
3. **Race info panel**: shows horses and odds to all players, host opens betting
4. **Betting panel**: timer (or host-controlled), players place win/place bets
5. **Race animation panel**: animated horses on a track, countdown then go
6. **Results panel**: finishing order, individual payouts, money updated
7. **Leaderboard panel**: running totals across all races so far, host clicks "Next Race"
8. **Final leaderboard panel**: session complete, winner declared

---

## Real-Time Events (Pusher)

Channel: `game-{sessionCode}`

| Event | Triggered by | Payload | Effect |
|---|---|---|---|
| `player-joined` | Server (on join) | `{ name, playerId }` | Lobby updates |
| `race-loaded` | Host action | `{ race: { name, venue, horses: [{ id, name, number, colour, odds }] } }` | All clients show race info panel (no finishPosition in payload) |
| `betting-opened` | Host action | — | Betting UI enabled |
| `betting-closed` | Host action | — | Bets locked |
| `race-started` | Host action | `{ horseSpeeds, seed }` | Animation begins (seed drives deterministic jostling on all clients) |
| `race-completed` | Server (after animation) | `{ results, payouts }` | Results panel |
| `leaderboard-updated` | Server | `{ players: [{ name, money }] }` | Leaderboard panel |
| `game-ended` | Host action | `{ finalStandings }` | Final leaderboard |

---

## Race Animation

- CSS-based: horses are `div` elements on a horizontal track
- Each horse's animation duration is calculated from its `finishPosition` so they cross the line in the correct order
- Mid-race jostling uses a seeded PRNG (seed sent in `race-started`) so all clients animate identically
- `horseSpeeds` in `race-started` is pre-calculated server-side from the sealed result
- Horses represented as simple icons (or emoji) for Phase 1

---

## Payout Calculation

**Win bet:** payout = stake × decimal odds (if finishes 1st)

**Place bet:** payout = stake × ((decimal odds - 1) / 4 + 1) if finishes in the places:
- 8+ runners: top 3
- 5-7 runners: top 2
- Fewer than 5 runners: no place betting offered (UI disables place option)

---

## Race Generation

Races are generated server-side — no external API required.

**Horse pool:** `data/horses.json` in the repo contains ~80 horse profiles, each with a name and colour. New names are drawn randomly from this pool each race.

**Odds assignment:** when the host configures a race, the server assigns odds tiers:
- 1–2 favourites: 2.0–3.5
- 2–3 mid-range: 4.0–8.0
- Remainder: longshots at 10.0–25.0

**Host customisation:** before opening betting, the host can rename any horse (e.g. after guests). Names are updated in the DB and broadcast via `race-loaded`.

**Outcome:** the server runs a weighted random draw (probability ∝ 1/odds) at race setup time and seals the `finishPosition` values in the `Horse` rows. These are never sent to clients until `race-completed`. The `horseSpeeds` in `race-started` are derived from the sealed result.

---

## Room Codes

Room codes are generated by calling the friendly-words-api at session creation:

```
GET https://friendly-words-api.netlify.app/?separator=-&count=1
→ { "phrase": "brave-mountain", ... }
```

The phrase is uppercased to produce the room code: `BRAVE-MOUNTAIN`. If a code is already in use by an active `GameSession`, the server retries up to 3 times before returning an error (practically never needed given ~4.4M combinations).

---

## Build Sequence

1. **Scaffold**: `create-next-app`, install Prisma, NextAuth, Pusher, Tailwind
2. **Database**: Neon provisioning via Vercel Marketplace, `prisma migrate dev`
3. **Auth**: Register and login pages with NextAuth credentials provider
4. **Session management**: Create game (call friendly-words-api for code), join game, initialise `currentMoney` from `startingMoney` on join
5. **Race generation**: seed `data/horses.json`, implement weighted random draw + odds assignment, host race setup UI (runner count + optional rename)
6. **Betting UI**: Win/Place bet form, validation against current money, disable place if < 5 runners
7. **Pusher wiring**: All real-time events connected
8. **Race animation**: CSS track and horses, seeded PRNG for jostling
9. **Payouts + leaderboard**: Settle bets after race, update `currentMoney`
10. **Host control panel**: Overlay controls for host (setup race, open bets, start race, next race)
11. **Polish**: Responsive layout, error states, loading states

---

## Verification

- Register two browser sessions (host + player), create/join game
- Host sets up a race (picks runners, optionally renames a horse): player sees horses and odds appear in real time
- Both sessions place bets: money deducted from balance
- Host starts race: both sessions see the animation simultaneously and identically
- Winner resolves: payouts credited, leaderboard updates
- Multiple races: leaderboard accumulates correctly
- Session end: final standings shown
