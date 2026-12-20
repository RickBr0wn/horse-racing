# Domain Glossary

## Game
A single multiplayer session where a group of people bet on horse races together using fake money. A Game has a host, a set of players, and runs for one or more races. Players join via a short code. Example: "Rich created a game. Here's the code."

Not called: session, room, party, lobby.

## Host
The player who creates and controls a Game. The Host loads races, opens and closes betting, and starts the race animation. There is exactly one Host per Game. The Host also participates as a player and can place bets.

Not called: admin, dealer, MC.

## Player
Anyone participating in a Game, including the Host. All Players start with the same amount of fake money and place bets on races. In UI copy, "Punter" may be used for flavour. In code and data models, always "Player".

Not called: participant, bettor, user (in domain contexts).

## Balance
The amount of fake money a Player holds, displayed in pounds (£). Onboarding makes clear no real money is involved. Starting Balance is set by the Host when creating a Game (default: £1,000).

Not called: chips, credits, coins, points.

## Lobby
The waiting state before a Game begins. Players join during the Lobby phase. Once the Host starts the Game, no new Players can join. The Host should not start until everyone is present.

## Race Count
The number of Races in a Game, set by the Host when creating the Game. Fixed for the duration. Players can see their progress (e.g. "Race 3 of 6"). Default: 6.

## Race
A single horse race within a Game. Races are fully simulated: there is no external race data API. Each Race has Conditions (Going and Distance). Who wins depends on each horse's stats against those Conditions, plus luck: reading the card helps, but upsets happen. See `docs/adr/0002-stable-and-stats.md`.

Not called: event, round, heat.

## Stable
The set of horses running in a Game: 16 characters with names, personalities and stats, created when betting first opens. Every Race's Field is drawn from the Stable, so the same horses run several times a night and Players get to know them.

Not called: roster, pool.

## Cast
The 20 fixed characters a Stable is drawn from (`src/lib/race/cast.ts`). Each keeps its Running Style and Stamina from Game to Game, so Players learn them; favourite Going and hidden stats are new each Game. A Stable is 16 of the Cast, those with finished art first.

## Field
The set of horses in a Race, always 8 runners, drawn from the Stable. Horses that have run least tonight are picked first, so each horse runs about three times in a 6-Race Game.

## Conditions
What a Race is run on, shown on the card while the Betting Window is open:
- **Going:** the ground, one of firm, good, soft or heavy. Every horse has a preferred Going and runs worse the further the ground is from it.
- **Distance:** sprint, mile or marathon. Sprinters like sprints, stayers like marathons, all-rounders don't mind. The Distance also sets how long the Race lasts on screen (about 38 s, 48 s or 60 s), and horses visibly run to their Stamina: a sprinter in a marathon goes off quick and tires, a stayer in a sprint is outpaced early. This only shapes how the Race unfolds; the result is decided first.

## Running Style
How a horse likes to run: front-runner (goes off fast), sits handy (mid-pack), or comes from behind (a closer). Style does not change how good a horse is. It changes how the Race looks: closers tend to win from behind, and front-runners lead early and sometimes fade.

## Stamina
Sprinter, all-rounder or stayer. Decides which Distance suits a horse.

## Form
A horse's finishing positions earlier tonight, oldest first, shown like a racecard: "3-1-5". "First run" before its first Race.

## Hidden stats
Each horse also has an ability and a consistency that Players never see. Form is the clue to them. They are stored server-side only and never sent to a client.

## Odds
Set by the bookie from the horses' stats and the Conditions, between 6/4 and 25/1, displayed in fractional format (e.g. 4/1). The bookie judges ability well but underrates how much the Going and Distance matter, so a Player who reads the card can sometimes find a horse that is better than its price.

## Bet
A wager placed by a Player on a horse before a Race. A Bet is always each-way: one stake, covering both Win and Place. The stake is split internally (half on Win, half on Place). Place terms for an 8-runner field: top 3 pay out at 1/4 of the Win odds.

Example: £50 each-way on Thunder Bolt at 8/1. Internally: £25 Win + £25 Place. If Thunder Bolt wins: £25 × 9 + £25 × 3 = £225 + £75 = £300 returned. If Thunder Bolt places (2nd or 3rd): £25 × 3 = £75 returned.

Not called: wager, stake (stake is the amount within a Bet).

## Stake
The amount of money placed on a Bet. Minimum £10. No maximum (up to the Player's current Balance). The Stake is the total each-way amount; half goes on Win, half on Place internally. One Bet per Player per Race.

## Betting Window
The period during a Race when Players can place their Bet. Opens when the Host starts betting. Closes automatically when all Players have placed their Bet or passed. The Host can close it early via an override (e.g. if a Player is absent). No timer. A Player may explicitly Pass to opt out of a Race without blocking others. A Player may change or cancel their Bet at any point while the Betting Window is open.

## Screens
Two distinct display contexts:
- **Betting screen**: optimised for individual devices (phone/tablet). Players place their Bet here.
- **Race screen**: optimised for a shared display (TV or laptop in the centre of the room). All Players watch the race animation together. Should be legible from a distance.

## Bet Visibility
During the Betting Window, Players can see who has placed a Bet (a tick next to their name) but not the details of what they bet on or how much. Bet details are revealed to all Players after the Betting Window closes.

## Game End
After the final Race, the Game ends with: (1) a winner announcement screen naming the winning Player, with confetti, (2) the final Leaderboard showing all standings. The Host dismisses the screen. No shareable card in Phase 1.

## Leaderboard
Shows all Players ranked by current Balance. Displayed automatically after every Race result. Also accessible at any time via a persistent button. Shows: rank, name, current Balance, and change from the previous Race (e.g. +£450 in green, -£100 in red).

## Race Animation
A chase-cam race with cartoon horses, a live commentary line and a slow-motion finish. The finish order is decided before the race; a Race Script decides how it unfolds on screen, chosen to match the runners' Running Styles.

## Bailout
A small automatic top-up given after a Race to any Player whose Balance is below the minimum Stake (£10), so they can keep betting. Amount: £50. Enabled by default. The Host can toggle it off when creating the Game.
