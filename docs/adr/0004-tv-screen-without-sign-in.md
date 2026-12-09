# 4. The TV screen opens with the Game code, without a sign-in

Date: 2026-12-09
Status: Accepted (Rich may revisit)

## Context
Race Night is played in one room with one shared screen (a TV or laptop) and everyone's phones. The shared screen, `/game/<code>/tv`, shows the lobby and join QR code, the parade ring, who backed what once betting closes, the race, results, the Leaderboard and the winner reveal.

Signing a TV browser in is awkward: typing an email and password with a remote, and the account would then be "in" the Game as a Player.

## Decision
The TV page needs only the Game code in its URL. It is display-only: it calls no server action except `finishRaceAction`, which settles a Race only after the server's own clock says it has finished, so calling it can never change an outcome or its timing.

It loads state through `loadRoomState`, the same allow-list the phones use. Finishing positions never appear before `race-started`, and no one's pick appears before betting closes.

## Consequences
- Anyone who knows or guesses a Game code can watch that Game: Player names, Balances, Bets after betting closes, and results. It is pretend money among friends, and the code is already the secret that lets someone join. We accept this.
- If Games ever involve strangers or anything of value, replace the bare code with a Host-issued TV token in the URL (a long random value stored on the Game, which needs a migration).
- Completion no longer depends on a phone being awake: the TV, or any phone, can trigger settlement once the Race is over.

## Addendum, 2026-12-09: pairing a TV (#27)
Typing `/game/<code>/tv` with a remote was the remaining clunk, so a TV can now pair instead. It opens `/tv` and shows a 4-letter code. The Host types that code on their phone, and the TV is sent to the Game's TV view. The TV still never signs in.

- The message carrying the Game code goes over a Pusher channel whose name is an HMAC of the pairing code, keyed with `AUTH_SECRET`. Knowing or guessing a code doesn't reveal the channel, so outsiders can't listen in and collect Game codes as Hosts pair. Only the server can turn a code into its channel.
- The server sends only after Pusher confirms someone is listening on that channel, so a mistyped code is reported rather than sent into nothing.
- No storage: pairing is a moment, not a record, so there's no migration. A code lasts 15 minutes, then the TV fetches a fresh one.
- The consequence above still stands. The Game code remains what lets someone watch or join, and pairing doesn't make it any easier to find.
