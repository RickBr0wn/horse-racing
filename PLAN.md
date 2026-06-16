# Plan: Horse Racing Party Game

## Context

A web app for groups (family, friends) to play a shared horse racing betting game together. One person acts as host and controls the pace: setting up races, opening betting, and starting the race animation. Everyone else places bets with fake money, watches the animated race, and competes on a leaderboard across a session of races. No real money is ever involved.

**Phase 1 scope (this plan):**
- Accounts (register/login, no persistent history yet)
- Host-controlled game sessions with a memorable room code
- Server-generated races with full race card data: horse name, jockey, trainer, form, silks, going
- Win + Place betting
- Animated race on screen (CSS-based, horses visually distinct by silk colours)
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

## Screen Flow

```
Lobby → Race Card → Betting Open → Race Day (3-2-1 + Animation) → Results → Leaderboard
```

Each screen is a distinct full-page moment — designed for a shared screen or projector.

| Screen | Host action to advance | What players see |
|---|---|---|
| **Lobby** | "Start Game" | Who has joined, room code |
| **Race Card** | "Open Betting" | Full race card: horses, jockeys, trainers, form, silks, going, odds |
| **Betting** | "Close Betting" | Bet slip UI, current balance, live bet feed |
| **Race Day** | "Start Race" | Countdown 3-2-1, then animated race |
| **Results** | "View Leaderboard" | Finishing order, individual payouts |
| **Leaderboard** | "Next Race" or "End Session" | Running totals across all races |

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
  going       Going       @default(GOOD)
  status      RaceStatus  @default(LOADING)
  startedAt   DateTime?
  completedAt DateTime?
  horses      Horse[]
  bets        Bet[]
}

model Horse {
  id             String      @id @default(cuid())
  raceId         String
  race           Race        @relation(fields: [raceId], references: [id])
  name           String
  number         Int
  jockeyName     String
  trainerName    String
  form           String      // e.g. "1-2-4-1" (last 4 results, most recent last)
  silkPrimary    String      // hex colour
  silkSecondary  String      // hex colour
  silkPattern    SilkPattern
  odds           Float       // decimal odds e.g. 4.5
  finishPosition Int?        // null until race completes; never sent to clients before race-completed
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
enum RaceStatus    { LOADING RACE_CARD BETTING_OPEN BETTING_CLOSED RACING RESULTS COMPLETE }
enum BetType       { WIN PLACE }
enum Going         { FIRM GOOD_TO_FIRM GOOD GOOD_TO_SOFT SOFT HEAVY }
enum SilkPattern   { PLAIN STRIPES SPOTS QUARTERS HOOPS }
```

---

## Page Structure

Single route `/game/[code]` for all players and the host. It listens on a Pusher channel and renders the appropriate full-screen panel based on `RaceStatus`:

1. **Lobby** — who has joined, host sees "Start Game"
2. **Race Card** — full paddock view: each horse's name, number, jockey, trainer, form, silk swatch, odds; going displayed prominently. Host sees "Open Betting" button. Players study the card and plan their bets.
3. **Betting** — bet slip UI, per-player balance, place win/place bet. Host sees live bet feed and "Close Betting" button. Place option disabled if < 5 runners.
4. **Race Day** — full-screen track, animated horses (rendered with silk colours). Countdown overlay: 3… 2… 1… GO! Then the race plays out.
5. **Results** — finishing order with horse name, jockey, odds. Each player sees their own payout highlighted.
6. **Leaderboard** — ranked player list with current balances. Host sees "Next Race" and "End Session".

Other routes:

| Route | Who | Purpose |
|---|---|---|
| `/` | Everyone | Landing: login / register / join or create game |
| `/auth/register` | New users | Register |
| `/auth/login` | Returning users | Login |
| `/game/new` | Host | Create a session, get room code |
| `/game/join` | Players | Enter room code to join |

---

## Real-Time Events (Pusher)

Channel: `game-{sessionCode}`

| Event | Triggered by | Payload | Effect |
|---|---|---|---|
| `player-joined` | Server (on join) | `{ name, playerId }` | Lobby player list updates |
| `race-card-shown` | Host action | `{ race: { name, venue, going, horses: [{ id, name, number, jockeyName, trainerName, form, silkPrimary, silkSecondary, silkPattern, odds }] } }` | All clients show Race Card panel (no finishPosition) |
| `betting-opened` | Host action | — | Bet slip UI activates |
| `betting-closed` | Host action | — | Bets locked |
| `race-started` | Host action | `{ horseSpeeds, seed }` | Countdown + animation begins |
| `race-completed` | Server (after animation) | `{ results, payouts }` | Results panel |
| `leaderboard-updated` | Server | `{ players: [{ name, money }] }` | Leaderboard panel |
| `game-ended` | Host action | `{ finalStandings }` | Final leaderboard |

---

## Race Animation

- CSS-based: horses are `div` elements on a horizontal track
- Each horse's silk colours (`silkPrimary`, `silkSecondary`, `silkPattern`) are used to render the jockey icon, making each horse visually distinct during the race
- Animation duration per horse derived from `finishPosition` — faster horses complete the track first
- Mid-race jostling uses a seeded PRNG (`seed` from `race-started`) so all clients animate identically
- `horseSpeeds` pre-calculated server-side from the sealed result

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

**Horse pool:** `data/horses.json` contains ~80 horse profiles (name, silk colour combination). A separate `data/jockeys.json` holds ~40 jockey names and `data/trainers.json` holds ~40 trainer names. On race setup, jockey and trainer are assigned randomly from their respective pools.

**Form:** each horse in `data/horses.json` has a pre-written form string (e.g. `"2-1-3-1"`). This is fixed per horse profile and displayed on the race card as recent history.

**Going:** host selects going condition before loading the race (or it is randomly assigned). Displayed prominently on the Race Card screen — e.g. "Newmarket — Good to Soft".

**Odds assignment:** server assigns odds tiers when generating the race:
- 1–2 favourites: 2.0–3.5
- 2–3 mid-range: 4.0–8.0
- Remainder: longshots 10.0–25.0

**Host customisation:** before opening betting, the host can rename any horse (e.g. after guests). Names are updated in the DB and broadcast via `race-card-shown`.

**Outcome:** server runs a weighted random draw (probability ∝ 1/odds) at race setup time and seals the `finishPosition` values in the `Horse` rows. These are never sent to clients until `race-completed`.

---

## Room Codes

Generated by calling the friendly-words-api at session creation:

```
GET https://friendly-words-api.netlify.app/?separator=-&count=1
→ { "phrase": "brave-mountain", ... }
```

Uppercased to produce the room code: `BRAVE-MOUNTAIN`. If already in use by an active `GameSession`, server retries up to 3 times (practically never needed given ~4.4M combinations).

---

## Build Sequence

1. **Scaffold**: `create-next-app`, install Prisma, NextAuth, Pusher, Tailwind
2. **Database**: Neon provisioning via Vercel Marketplace, `prisma migrate dev`
3. **Auth**: Register and login pages with NextAuth credentials provider
4. **Session management**: Create game (call friendly-words-api for code), join game, initialise `currentMoney` from `startingMoney` on join
5. **Race generation**: seed `data/horses.json`, `data/jockeys.json`, `data/trainers.json`; implement weighted random draw + odds assignment; host race setup UI (runner count, going, optional rename)
6. **Race Card screen**: display full horse details, silks swatch, form, going
7. **Betting UI**: Win/Place bet form, validation against current money, disable place if < 5 runners
8. **Pusher wiring**: All real-time events connected
9. **Race animation**: CSS track, silk-coloured horse icons, seeded PRNG jostling, countdown overlay
10. **Payouts + leaderboard**: Settle bets after race, update `currentMoney`
11. **Host control panel**: Overlay controls for host at each stage
12. **Polish**: Responsive layout, error states, loading states

---

## Verification

- Register two browser sessions (host + player), create/join game
- Host sets up a race: player sees full race card (horses, jockeys, trainers, form, going, odds) in real time
- Host opens betting: both sessions place bets, money deducted from balance
- Host starts race: both sessions see identical 3-2-1 countdown and animation; horses visually distinct by silks
- Race completes: results panel shows finishing order and per-player payouts
- Multiple races: leaderboard accumulates correctly
- Session end: final standings shown
