# Roadmap

The order we're working in. Update it as milestones land: tick items, add the PR number, move dates.
Sizes: **S** = one evening, **M** = a few sessions, **L** = a week or more. Each milestone is one or more PRs.

**Guiding idea:** the race is the payoff, and betting should be a real decision. Horses you know, stats that matter, a race that tells their story.

| # | Milestone | Size | Depends on | Status |
|---|---|---|---|---|
| 0 | Race engine v2 (scripts, chase cam, slow-mo) | L | | ✅ Done (#4 prototype, #5) |
| 1 | Make the core loop solid | M | | ✅ Done (#7) |
| 2 | Finish the night (game end, leaderboard, change Bet) | M | 1 | ✅ Done (#8) |
| 3 | 🎄 Playtest #1 with real people | S | 2 | ⬜ Next: needs Rich |
| 4 | Design the Stable and stats (decide, then simulate) | M | 3 | ✅ Done ahead of the playtest, retune after (#9, #10) |
| 5 | Build the Stable and stats engine | L | 4 | ✅ Done (#10) |
| 6 | Betting card deck: prototype, then build | M | 5 | ✅ Done: variant B, list plus card (#11 prototype, #16) |
| 7 | Character art | L | style guide, runs in parallel | 🟡 Built (#13, #14, #15): pipeline, fixed cast, art in the race and on the cards. 12 of 20 horses drawn, the rest show placeholders until Rich adds them |
| 8 | Shared-screen polish and playtest #2 | M | 5, 6, 7 | 🟡 Built (#17), playtest #2 needs Rich |
| 9 | Release polish: CI, hardening, accessibility, copy, look, sound | L | 8 | ✅ Done (#12, #18 to #26) |

Milestones 1 to 3 give us a **complete, playable game** with today's horses. Everything after that makes the bets meaningful.

---

## 1. Make the core loop solid (M)
Bugs found in the project review. These would bite during a real game.

- [x] Refreshing after a result loses it: the race page only loads unfinished Races, so everyone drops back to "waiting". The Host button also always says "Race 1", and after the final Race it errors.
- [x] Double-tap duplicates: nothing in the database stops two Bets per Player per Race, or two Races with the same number. Add unique constraints and atomic status changes.
- [x] `completeRaceAction` doesn't check the caller is in the Game.
- [x] Bailout gap: a Player left below the £10 minimum (but above £0) is stuck for the rest of the night. Bailout now triggers below the minimum Stake, for every Player.
- [x] Outsider odds include 33/1, but CONTEXT.md says 10/1 to 25/1. Code now follows the spec.
- [x] Clear the remaining lint errors.

**Done when:** a full night can be played with refreshes and double-taps and nothing breaks.

## 2. Finish the night (M)
The rest of Phase 1 from PLAN.md.

- [x] Game End: set the Game to `COMPLETE`, fire a `game-ended` event, winner screen with confetti, final standings.
- [x] Leaderboard button available at any time.
- [x] Change or cancel a Bet while the Betting Window is open (CONTEXT.md promises this).
- [x] Results and leaderboard readable on the shared screen.

**Done when:** a Game runs from Lobby to winner screen with no dead ends.

## 3. 🎄 Playtest #1 (S)
- [ ] Play a full night with friends or family: one TV, everyone on phones.
- [ ] Write down what was confusing, what dragged, and what got a reaction.
- [ ] Feed the findings into milestones 4 to 8 before starting them.

## 4. Design the Stable and stats (M)
Decide before building. This changes the domain model, so the decisions go into CONTEXT.md and a new ADR.

- [x] **Stable:** a recurring set of about 16 to 20 characters per Game; each horse runs several times a night, so form builds up. (Permanent cast across Games stays in the backlog.)
- [x] **Stats in plain words:** running style (front-runner, closer, mid-pack), stamina, preferred going, consistency.
- [x] **Race conditions:** the going (firm to heavy) and maybe distance, set per Race.
- [x] **Odds with blind spots:** the bookie prices from the same information but misses some things, so reading the card can find value.
- [x] **Skill against luck:** reading the card gives a noticeable edge, never a guarantee. Upsets keep happening.
- [x] **Logic prototype:** simulate thousands of races to tune the numbers until the above holds.
- [x] Update CONTEXT.md (Field, new terms: Stable, Going, Running Style, Form), and write an ADR.

**Done when:** the numbers are tuned in simulation and the domain docs are updated.

## 5. Build the Stable and stats engine (L)
- [x] Horse model and database migration (Stable per Game).
- [x] Stats and conditions drive the finish order.
- [x] Odds priced from the stats, blind spots included.
- [x] **Scripts match running style:** closers get comeback scripts, front-runners with poor stamina get "leader fades". The card and the race tell the same story.
- [x] Form tracked across the night.
- [x] Tests covering the targets from milestone 4.

## 6. Betting card deck (M)
- [x] UI prototype with 2 or 3 versions to try on a phone: (A) swipe right to shortlist, then compare the shortlist; (B) plain list, tap a horse for its card; (C) sideways carousel with the odds always visible. (#11)
- [x] Verdict, then build the winner: B. (#16)
- [x] Card front: art, name, odds, form, running-style icon, a joke line. Flip side: stats in plain words and a tip. (#16)
- [x] Fast path for people who don't want to read: jump straight to a list. (#16)
- [ ] Riders only if they affect the result. Otherwise a fun line on the horse's card.

## 7. Character art (L, made with Claude and ChatGPT, runs in parallel)
- [x] Style guide: one hero character finished first and used as the reference for every other character.
- [x] Format spec: what the code needs (run cycle frames or separate parts, sizes, card portrait, head-only icon). (#13)
- [ ] The full Stable, matching the style guide: 12 of 20 approved, 13 Turkey Trot onwards still to draw.
- [x] Replace the SVG placeholder runners and add the card art (horses without art keep the placeholder until theirs lands). (#15)

Can start at any time. It only needs to be ready by milestone 8.

## 8. Shared-screen polish and playtest #2 (M)
- [x] TV mode: race and results laid out for the room; phones for betting. (#17)
- [x] Parade ring on the TV during the Betting Window. (#17)
- [x] Onboarding copy, and making clear no real money is involved. (#17)
- [ ] Playtest #2, compared against the notes from playtest #1.

## 9. Release polish (L, the unattended loop in docs/LOOP_PLAN.md)
- [x] CI, coverage, server action tests, Playwright. (#12)
- [x] Race settlement in one transaction. (#18)
- [x] End-to-end test of a full night. (#19), and the refresh bug it found. (#20)
- [x] Accessibility pass, WCAG 2.2 AA. (#21)
- [x] Copy pass. (#22)
- [x] Visual consistency pass. (#23)
- [x] Welcome screens. (#24)
- [x] Sound: crowd, hooves, bell, fanfare, and a commentator. (#25)
- [x] Final review over everything: Stable creation race and favourite odds fixed. (#26)

---

## Backlog (not scheduled)
- A real racecaller voice for the commentator (a paid AI voice; only `src/lib/sound/voice.ts` changes).
- Permanent cast with lifetime form and stats across Games.
- Secret tips: some Players privately get inside information.
- More bet types (deferred in PLAN.md).
- Shareable winner card.
