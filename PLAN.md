# Plan: Horse Racing Party Game

## Context

A web app for groups (family, friends) to play a shared horse racing betting game together. One person acts as host and controls the pace: loading real historical races, opening betting, and starting the race animation. Everyone else places bets with fake money, watches the animated race, and competes on a leaderboard across a session of races. No real money is ever involved.

**Phase 1 scope (this plan):**
- Accounts (register/login, no persistent history yet)
- Host-controlled game sessions with a room code
- Real historical race data from a horse racing API
- Win + Place betting
- Animated race on screen (CSS-based, driven by real historical result)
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
| Race data | The Racing API (theracingapi.com) | UK/Ireland historical race data with horses, odds, and results. Verify API access and pricing before committing. |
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
  code           String          @unique  // e.g. "XMAS42"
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
  currentMoney  Int
  joinedAt      DateTime    @default(now())
  bets          Bet[]
}

model Race {
  id          String      @id @default(cuid())
  sessionId   String
  session     GameSession @relation(fields: [sessionId], references: [id])
  raceNumber  Int
  apiRaceId   String      // ID from The Racing API
  raceName    String
  venue       String
  horses      Json        // Array of { id, name, number, odds, finishPosition }
  status      RaceStatus  @default(LOADING)
  startedAt   DateTime?
  completedAt DateTime?
  bets        Bet[]
}

model Bet {
  id              String        @id @default(cuid())
  raceId          String
  race            Race          @relation(fields: [raceId], references: [id])
  sessionPlayerId String
  player          SessionPlayer @relation(fields: [sessionPlayerId], references: [id])
  horseId         String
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
2. **Race info panel**: host has loaded a race, shows horses and odds, host opens betting
3. **Betting panel**: timer (or host-controlled), players place win/place bets
4. **Race animation panel**: animated horses on a track, countdown then go
5. **Results panel**: finishing order, individual payouts, money updated
6. **Leaderboard panel**: running totals across all races so far, host clicks "Next Race"
7. **Final leaderboard panel**: session complete, winner declared

---

## Real-Time Events (Pusher)

Channel: `game-{sessionCode}`

| Event | Triggered by | Payload | Effect |
|---|---|---|---|
| `player-joined` | Server (on join) | `{ name, playerId }` | Lobby updates |
| `race-loaded` | Host action | `{ race: { name, venue, horses, odds } }` | All clients show race info panel |
| `betting-opened` | Host action | — | Betting UI enabled |
| `betting-closed` | Host action | — | Bets locked |
| `race-started` | Host action | `{ horseSpeeds }` | Animation begins |
| `race-completed` | Server (after animation) | `{ results, payouts }` | Results panel |
| `leaderboard-updated` | Server | `{ players: [{ name, money }] }` | Leaderboard panel |
| `game-ended` | Host action | `{ finalStandings }` | Final leaderboard |

---

## Race Animation

- CSS-based: horses are `div` elements on a horizontal track
- Each horse's animation duration is calculated so they finish in the correct historical order
- Mid-race randomness added (jostling) so the outcome isn't obvious from the start position alone
- `race-started` event includes pre-calculated speed data so all clients animate identically
- Horses represented as simple icons (or emoji) for Phase 1

---

## Payout Calculation

**Win bet:** payout = stake × decimal odds (if finishes 1st)

**Place bet:** payout = stake × ((decimal odds - 1) / 4 + 1) if finishes in the places:
- 8+ runners: top 3
- 5-7 runners: top 2
- Fewer than 5 runners: no place betting offered

---

## Race Data (The Racing API)

- Fetch a list of historical races (endpoint: `/racecards/historical` or similar)
- Host browses/selects a race from within the app
- Store horse names, numbers, SP (starting price) odds, and finishing positions
- Keep the finishing positions hidden from the client until the race is "completed"
- Verify API availability, free tier limits, and UK historical data depth before starting build

---

## Build Sequence

1. **Scaffold**: `create-next-app`, install Prisma, NextAuth, Pusher, Tailwind
2. **Database**: Neon provisioning via Vercel Marketplace, `prisma migrate dev`
3. **Auth**: Register and login pages with NextAuth credentials provider
4. **Session management**: Create game, generate code, join game
5. **Race API integration**: Fetch historical races, host race picker UI
6. **Betting UI**: Win/Place bet form, validation against current money
7. **Pusher wiring**: All real-time events connected
8. **Race animation**: CSS track and horses
9. **Payouts + leaderboard**: Settle bets after race, update `currentMoney`
10. **Host control panel**: Overlay controls for host (load race, open bets, start race, next race)
11. **Polish**: Responsive layout, error states, loading states

---

## Verification

- Register two browser sessions (host + player), create/join game
- Host loads a race: player sees horses and odds appear in real time
- Both sessions place bets: money deducted from balance
- Host starts race: both sessions see the animation simultaneously
- Winner resolves: payouts credited, leaderboard updates
- Multiple races: leaderboard accumulates correctly
- Session end: final standings shown
