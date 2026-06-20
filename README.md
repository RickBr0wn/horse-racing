# Horse Racing

A multiplayer horse racing party game for groups. Players bet fake money on simulated races, controlled by a Host, and compete on a leaderboard across a fixed number of races.

## How it works

- A **Host** creates a game and shares a short join code
- **Players** join on their own devices and place each-way bets during the Betting Window
- The Host starts the race and everyone watches the animated result on a shared screen
- Balances update after each race. After the final race, the richest player wins

Races are fully simulated: horse names, odds, and finishing positions are all generated in-app. No external race data.

## Stack

- **Framework**: Next.js App Router, TypeScript
- **Database**: Neon (PostgreSQL) with Prisma ORM
- **Auth**: NextAuth.js (credentials provider)
- **Real-time**: Pusher Channels
- **Styling**: Tailwind CSS

## Setup

Copy `.env.example` to `.env.local` and fill in the values:

```
DATABASE_URL=""                  # Neon PostgreSQL connection string
AUTH_SECRET=""                   # NextAuth secret: openssl rand -base64 32
PUSHER_APP_ID=""                 # Pusher credentials (server-side)
PUSHER_SECRET=""
NEXT_PUBLIC_PUSHER_KEY=""        # Pusher credentials (client-side)
NEXT_PUBLIC_PUSHER_CLUSTER=""
```

Then run:

```bash
pnpm install
pnpm db:migrate
pnpm dev
```

## Dev commands

```bash
pnpm dev          # start dev server
pnpm db:migrate   # run prisma migrate dev
pnpm db:studio    # open Prisma Studio
```
