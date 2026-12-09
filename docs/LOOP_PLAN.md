# Loop plan: take the game to release quality

Written 2026-12-09 for an unattended `/loop`. Each iteration: read this file, take the **first unticked task**, finish it to the quality bar below, tick it (with the PR number), then carry on. Read `CLAUDE.md`, `CONTEXT.md`, `docs/adr/`, `docs/ROADMAP.md` and `docs/HANDOFF.md` once at the start of a fresh session.

Suggested loop prompt:
> Work through docs/LOOP_PLAN.md: take the first unticked task, complete it to the quality bar, tick it, then continue. Stop only at a Rich-only gate.

## Notes for Rich (newest first)
- **2026-12-09: stray `public/artwork/` folder left in place.** It's untracked, so it won't be committed. It holds an older export of Copper Kettle (same size, different bytes from the approved files, saved at 01:03 that morning), so check you don't need it, then delete it. Claude's permission settings blocked deleting it: delete it yourself when convenient.
- **2026-12-09: branch protection is not on.** GitHub only offers it (and rulesets) on public repos or GitHub Pro, and this repo is private on the free plan. Options: make the repo public, upgrade to Pro (about $4 a month), or live without it. Until then Claude checks `gh pr checks` itself and never merges a PR that isn't green.

## Ground rules
- **Branches and PRs:** one branch and one PR per task group (the headings below), branched from a fresh `main`.
- **Claude merges its own PRs (Rich approved, 2026-12-09)**, but only when all of these hold:
  1. CI is green (lint, typecheck, tests, build) and the Vercel preview deployed.
  2. Checked in the real app, and a `/code-review` of the PR's diff has been run and its real findings fixed.
  3. **No database migration in the PR.** Merging deploys to production, and the live site would break until the migration runs. Leave those PRs open for Rich, note them in the log, and carry on with work that doesn't depend on them.
  4. Squash merge, keep the branch.
  5. If a merge breaks something, fix it forward or open a revert PR. Never force-push `main`.
  6. Add a line to the merge log below: date, PR number, one-line summary.
- **GitHub repo settings are allowed (Rich approved, 2026-12-09):** branch protection, required checks, merge options. Still ask before adding repo secrets (never copy values from `.env` into GitHub unasked) and before changing Vercel project settings.
- **PR descriptions** follow the global CLAUDE.md: the problem, the approach and what was rejected, concepts in plain English.
- **Next.js 16.2.9:** read the relevant page in `node_modules/next/dist/docs/` before writing Next code.
- **Domain language** from CONTEXT.md. No em dashes in any copy.
- **Rich-only gates (stop and leave a note at the top of this file):** merging a PR that breaks the conditions above, applying a migration to the shared Neon database, deleting branches or PRs, anything that costs money. Everything else: pick the recommended default, build it, flag it in the PR.
- **Don't block on art.** 12 of 20 horses are approved (13 Turkey Trot onwards still to draw). Everything must work with any number of approved horses, and adding a horse later must be: drop two PNGs in `docs/art/approved/`, run one script, done.

## Quality bar (every task)
- `pnpm lint`, `pnpm test` and `pnpm build` all pass.
- Seen working in the real app (the `run` skill or a browser), on a phone-sized viewport and on a TV-sized one where relevant. Screenshots in the PR for visual work.
- New logic has tests. Race and odds logic keeps the milestone 4 targets (ADR 0002).
- Honours `prefers-reduced-motion`, has loading, empty and error states, and works after a refresh mid-Race.
- Finishing positions never reach the client before `race-started` (CLAUDE.md key rule).

## Merge log
_(newest last)_
- 2026-12-09, #12: CI workflow, coverage, server action tests, Playwright setup.
- 2026-12-09, #13: art pipeline (`pnpm art`) and approved horses 1 to 12.
- 2026-12-09, #14: fixed cast of 20 characters (ADR 0003).
- 2026-12-09, #15: character art in the race and on the betting screens.
- 2026-12-09, #16: betting card deck (list plus card, variant B).
- 2026-12-09, #17: TV screen, parade ring and onboarding copy (milestone 8).
- 2026-12-09, #18: Race settlement in one transaction; concurrent callers skip the lock and retry.
- 2026-12-09, #19: end-to-end test of a full night.
- 2026-12-09, #21: accessibility pass (WCAG 2.2 AA audit on every screen, 44px targets, spoken odds, dialog focus).
- 2026-12-09, #22: copy pass (error messages in the game's voice, domain terms capitalised, ellipses).
- 2026-12-09, #23: visual consistency (shared `ui` tokens; sign-in, register, new Game and join moved onto the dark style).
- 2026-12-09, #20 (merged by Rich): `Game.winnerRevealedAt`, so a refresh after the standings shows them.
- 2026-12-09: Rich applied #20's migration; full-night e2e passes.
- 2026-12-09, #24 (merged at Rich's request): welcome screens, with the cast galloping in and a lobby menu fronted by cast characters.
- 2026-12-09, #25: sound (synthesised crowd, hooves, bell, fanfare, browser-voice commentator; TV on, phones off).
- 2026-12-09, #26: final review fixes (Stable created once behind a per-Game lock; odds ladder below 6/4), roadmap and handoff updated. Loop complete.

---

## 0. CI and test foundations (branch `chore/ci`, do this first)
- [x] GitHub Actions workflow on every PR and push to `main`: pnpm install (cached), `prisma generate`, lint, `tsc --noEmit` (add a `typecheck` script), `pnpm test`, `pnpm build`. Use dummy env values for anything the build reads; no real secrets in CI. If the build truly needs a secret, stop and ask Rich to add it as a repo secret.
- [x] Vitest config with coverage reporting (report only, no threshold to game).
- [x] Fill test gaps in existing logic: odds pricing, Bailout rules, Bet change and cancel, game end. Server actions get tests with the database mocked at the Prisma boundary.
- [x] Playwright set up for the end-to-end smoke test in section F (runs locally against the dev database; not in CI yet, because it needs Neon and Pusher credentials).
- [x] Merge this PR, then turn on branch protection (merged #12; protection blocked on the free plan, see notes above) for `main` with `gh api`: require the CI check to pass before merging, block force pushes and deletion. Leave admin bypass off so Claude can't merge a red PR either. Then start section A.

## A. Art pipeline (milestone 7, branch `feature/m7-character-art`)
- [x] This branch already has one unmerged commit (art direction and prompts); rebase it onto the fresh `main` after section 0 merges. Commit the approved art, the prompts and this plan on it. Delete the stray `public/artwork/` folder (it only holds a copy of Copper Kettle).
- [x] Processing script (`scripts/process-art.ts`, `pnpm art`): for every pair in `docs/art/approved/`, make the character fully opaque, remove the speck haze around the sticker border, crop to the character, scale every horse to the same size, export compressed WebP to `public/art/stable/`, and produce a saddle cloth mask (the flat cyan area) so code can recolour it per lane. Idempotent; rerun whenever horses are added. Check the output by eye on the dark green background.
- [x] Document the "add a horse" steps in HANDOFF.md.

## B. Fixed cast in code (milestone 7)
- [x] The 20 characters from HANDOFF.md as data: name, coat, accessory, personality, joke line, fixed Running Style and Stamina (spread so every style is represented and the cast is balanced; check against the balance simulator's targets), and whether art exists (derived from the processed files).
- [x] The Stable draws 16 per Game, preferring characters with art; any without art fall back to the SVG placeholder. Favourite Going and hidden ability stay random per Game. Update ADR 0002 or add an ADR if this changes a decision.
- [x] Tests: draw size, no duplicates, fixed stats stay fixed across Games, balance targets still hold.

## C. Art in the race and the betting screen (milestone 7)
- [x] Running images replace the SVG runners in the chase cam, with the saddle cloth recoloured to each lane colour.
- [x] Expressions (tired, pushing, joy) drawn in code on top of the art, tied to the race script.
- [x] Portraits on the betting list, results and leaderboard where horses appear.
- [x] Performance: images preloaded before the race starts, no jank on a mid-range phone (check with CPU throttling).
- [x] Close out milestone 7 in ROADMAP.md.

## D. Betting card deck (milestone 6)
- [x] **Default: variant B (list plus card)**, with C's idea of odds always visible in the list. Reason: fastest to scan for tired Players at a party, and the list is already the fast path. If Rich has given a verdict on #11 by now, build that instead.
- [x] Card front: portrait, name, odds, form, running-style icon, joke line. Back: stats in plain words, green or red against today's Going, one-line tip.
- [x] Wire into the real Bet flow (place, change, cancel), replacing the current betting list.
- [x] Leave a comment on #11 saying it's superseded; Rich closes it.

## E. Shared screen and onboarding (milestone 8, minus the playtest)
- [x] TV mode: race and results laid out for the room, phones for betting.
- [x] Parade ring on the TV during the Betting Window: the Field walking round, with odds.
- [x] Onboarding copy: how to join, how each-way works, clear that no real money is involved.
- [ ] Playtest #2 stays unticked in ROADMAP.md (needs Rich and real people).

## F. Polish and hardening
- [x] Settle a Race in one database transaction (status, payouts, Balances), so a crash midway can't leave it half paid. Raised in #17's review. (#18)
- [x] End-to-end smoke test of a full night (Host plus 3 Players, all Races, a Bailout, a Bet change, a refresh mid-Race, game end). (#19; the bug it found is fixed in #20, migration applied)
- [x] Accessibility pass: contrast on the dark green UI, focus states, screen-reader labels on odds and Bet buttons, tap targets at least 44px. (#21)
- [x] Copy pass: every screen in the game's voice, no em dashes, canonical domain terms. (#22)
- [x] Visual consistency pass: spacing, type scale and colours across lobby, betting, race, results, leaderboard and winner screens. (#23)
- [x] Sound (#25, Rich: "sound is important", so no longer optional; includes a commentator voice): crowd noise building into the slow-motion finish, off by default on phones, with a mute control.
- [x] Final review: run `/code-review` at high effort over everything since `main`, fix what's real. (#26: Stable creation behind a per-Game lock; odds ladder below 6/4 so favourites carry the margin)

## Done
When every box above is ticked, update ROADMAP.md and HANDOFF.md, list what's waiting on Rich (unmerged PRs and why, migrations, the 8 remaining horses, playtests), and stop the loop.
