# Handoff: resume here (updated 2026-12-09, evening)

## Where things stand
- **The game is release-ready apart from playtests and the last 8 horses.** All milestones are built and merged (see `docs/ROADMAP.md`). The unattended loop in `docs/LOOP_PLAN.md` finished: CI (#12), settlement in one transaction (#18), a full-night end-to-end test (#19, #20), accessibility (#21), copy (#22), a consistent look (#23), welcome screens (#24), sound with a commentator (#25), and a final review (#26).
- **Database:** all migrations applied, including `winnerRevealedAt` (#20). Migrations run over `DIRECT_URL`, Neon's direct connection rather than the pooler (see `prisma.config.ts`).
- **Draft prototypes (never merge; they're the record):** #4 race animation, #9 Stable balance simulator, #11 card deck.
- **Tests:** `pnpm test` (unit, runs in CI) and `pnpm e2e` (Playwright, local only: it uses the dev database and Pusher).

## Waiting on Rich
1. **Playtests (milestones 3 and 8):** a full night with real people, one TV and everyone on phones. Try the sound on the actual TV: the commentator uses the browser's built-in voice, which varies a lot by device.
2. **Character art:** horses 13 (Turkey Trot) to 20 still to draw. Instructions below. Until then those horses show placeholders.
3. **A real commentator voice (optional, costs money):** a paid AI voice (ElevenLabs or OpenAI text-to-speech) would sound like a proper racecaller. Only `src/lib/sound/voice.ts` changes.
4. **Stray `public/artwork/` folder:** an older Copper Kettle export, untracked. Check you don't need it, then delete it.
5. **Branch protection:** not available on a private repo on GitHub's free plan. Options: make the repo public, GitHub Pro (about $4 a month), or live without it.

## Character art: how to continue
1. Open the ChatGPT chat that drew Copper Kettle. It must be the same chat, so it keeps the style.
2. Work down `docs/art/stable-prompts.md`, starting at **13. Turkey Trot**. Each horse takes two messages: the main prompt (running pose only), then the follow-up (portrait only). Asking for both in one message makes ChatGPT combine them.
3. Save each result as `<name>-run.png` and `<name>-portrait.png` in one folder.
4. Paste them to Claude every 3 or 4 horses for checking. Claude checks each against the rules below and either approves it or gives the exact line to send ChatGPT to fix it.

**Reject and redo a horse if:**
- the pose has gone flat (it must match Copper Kettle: body tilted up, head high)
- the saddle cloth isn't plain flat cyan
- it has anything besides its one accessory
- the face looks angry
- the image isn't square

### Approved so far (in `docs/art/approved/`)
Horses 1 to 12 in the table below. **Copper Kettle** is the hero and the style reference for every other horse. Carry on from **13. Turkey Trot**.

### Art direction (decided, Claude is art director)
- **Style A:** bold dark brown outline, flat colours, one hard-edged shadow tone, and a thick cream sticker border so the horses stand out on the dark green UI. Rejected: B (no outline, the mane merges into the body when small), C (texture turns to noise when small), D (glossy, looks like a generic mobile game).
- **Two images per horse:** one side-on gallop pose and one head-and-neck portrait. No jockeys.
- **Race expressions** (tired, pushing, joy) are drawn in code on top of the art, not as extra images.
- **The saddle cloth is always flat cyan** so code can recolour it to each lane's colour.
- **A fixed cast of 20 characters:** each Game's Stable draws 16 of them. Each character keeps its Running Style and Stamina from night to night, so Players learn them. Favourite Going and hidden ability stay random per Game.

### The cast
| # | Name | Coat | Accessory | Personality |
|---|---|---|---|---|
| 1 | Copper Kettle | chestnut | yellow knitted scarf | cheerful show-off |
| 2 | Silver Arrow | dappled grey | red sweatband | earnest gym fanatic |
| 3 | Iron Duke | jet black | monocle | posh, grumpy, lovable |
| 4 | Lady Fortune | snow white, lilac mane | pearl necklace | glamorous diva |
| 5 | Midnight Thunder | black, white blaze | sunglasses | far too cool |
| 6 | Hay There | palomino | straw hat | laid-back farm lad |
| 7 | Mane Attraction | chestnut, huge blonde mane | flower behind ear | vain |
| 8 | Gallop Poll | bay | round reading glasses | nerdy number cruncher |
| 9 | Neigh Sayer | blue roan | flat cap | grumbling pessimist |
| 10 | Mince Pie Runner | liver chestnut, white socks | red and white bobble hat | always eating |
| 11 | Christmas Cracker | brown and white patches | paper party crown | party animal |
| 12 | Mulled Wine | dark bay | burgundy velvet bow tie | smooth charmer |
| 13 | Turkey Trot | dun | spotted bandana | scatterbrain |
| 14 | Jingle Legs | cream | jingle bell collar | gangly, all legs |
| 15 | Snowflake | pure white | ice blue earmuffs | shy |
| 16 | Champagne Charlie | champagne gold | tiny top hat | flash |
| 17 | Red Baron | deep red chestnut | leather flying cap and goggles | daredevil |
| 18 | Ruby Tuesday | strawberry roan | big red bow | sweet but fierce |
| 19 | Black Magic | black, purple mane | magician's cape | mysterious |
| 20 | Highland Fling | shaggy grey | tartan beret | dancer |

## Adding a horse (once its art is approved)
1. Save the two approved images as `docs/art/approved/<slug>-run.png` and `docs/art/approved/<slug>-portrait.png`. The slug is the name in lower case with hyphens, e.g. `turkey-trot`.
2. Run `pnpm art`. It rebuilds everything in `public/art/stable/` and `src/lib/race/art-manifest.json`, and takes a few seconds.
3. Open `docs/art/preview.png` and check the new horse: clean edge on the dark green, and its saddle cloth showing in a lane colour.
4. Commit the PNGs, the new WebP files, the manifest and the preview together. A test fails if a pair is in `approved/` but missing from the manifest, so a forgotten `pnpm art` shows up in CI.

What `pnpm art` does, for each pair:
- makes the character fully opaque (the ChatGPT PNGs are about 95% opaque) and removes the haze of specks around the sticker border
- crops to the character and fits it into a fixed canvas (run 640x512, portrait 384x384), so every horse is the same size
- exports compressed WebP (about 70 KB per horse)
- saves `<slug>-cloth.webp`: the cyan saddle cloth in white, with its shading, so code can recolour it to the lane colour. If it prints "no saddle cloth found", the cloth isn't flat cyan: redo the art.

## Other notes
- **Next.js 16.2.9:** read `node_modules/next/dist/docs/` before writing Next code.
- **Dev server:** if the CSS looks stale after adding a new animation, restart it.
- **Tailwind v4 drops keyframes no class uses:** register animations in `@theme` in `globals.css`.
- **Squash merges and stacked PRs:** squash-merging a PR that another PR is built on leaves the second one in conflict. Fix it by rebasing it onto main with `git rebase --onto origin/main <old base commit>`.
