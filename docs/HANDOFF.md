# Handoff: resume here (written 2026-12-09, late)

## Where things stand
- **Merged to main:** race engine v2 (#5), roadmap (#6), milestone 1 core loop (#7), milestone 2 finish the night (#8), milestones 4 and 5 Stable and stats engine (#10).
- **Database:** all migrations applied, including `StableHorse`. Migrations now run over `DIRECT_URL`, Neon's direct connection rather than the pooler (see `prisma.config.ts`).
- **Draft prototypes (never merge; they're the record):** #4 race animation, #9 Stable balance simulator, #11 card deck.

## Waiting on Rich
1. **Character art (milestone 7):** generate horses 3 to 20 with ChatGPT. Instructions below.
2. **Card deck verdict (milestone 6):** try `/prototype/card-deck` on #11's Vercel preview on a phone. Pick A (swipe deck), B (list + card) or C (carousel), or say which bits to combine.
3. **Playtest #1 (milestone 3):** a full night with real people, whenever it can happen.

## Character art: how to continue
1. Open the ChatGPT chat that drew Copper Kettle. It must be the same chat, so it keeps the style.
2. Work down `docs/art/stable-prompts.md`, starting at **3. Iron Duke**. Each horse takes two messages: the main prompt (running pose only), then the follow-up (portrait only). Asking for both in one message makes ChatGPT combine them.
3. Save each result as `<name>-run.png` and `<name>-portrait.png` in one folder.
4. Paste them to Claude every 3 or 4 horses for checking. Claude checks each against the rules below and either approves it or gives the exact line to send ChatGPT to fix it.

**Reject and redo a horse if:**
- the pose has gone flat (it must match Copper Kettle: body tilted up, head high)
- the saddle cloth isn't plain flat cyan
- it has anything besides its one accessory
- the face looks angry
- the image isn't square

### Approved so far (style reference, in `docs/art/approved/`)
1. **Copper Kettle:** hero and the style reference for every other horse.
2. **Silver Arrow:** approved, but his pose came out flatter than Copper Kettle's. That's why every prompt now insists on the pose.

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

## What Claude builds once the art is in (milestone 7, branch `feature/m7-character-art`)
1. **A processing script** for every image (done: `pnpm art`, see above):
   - make the horse fully solid (the ChatGPT PNGs are only about 95% opaque) and remove the faint haze of specks around the border
   - crop to the character and scale every horse to the same size
   - find the cyan saddle cloth so it can be recoloured to the lane colour
   - export compressed WebP files to `public/art/stable/`
2. **The fixed cast in code:**
   - the 20 characters with their fixed Running Style and Stamina
   - the Stable draws 16 of them per Game
   - the existing `StableHorse` table already stores the name, so no migration is expected
3. **Swap in the art:**
   - the running images replace the SVG placeholder runners in the chase cam
   - the portraits go on the betting list and the cards
   - the expression overlays are drawn in code
4. **The card deck:** build the winning variant from #11 with the real portraits, then close #11.

## Other notes
- **Next.js 16.2.9:** read `node_modules/next/dist/docs/` before writing Next code.
- **Dev server:** if the CSS looks stale after adding a new animation, restart it.
- **Tailwind v4 drops keyframes no class uses:** register animations in `@theme` in `globals.css`.
- **Squash merges and stacked PRs:** squash-merging a PR that another PR is built on leaves the second one in conflict. Fix it by rebasing it onto main with `git rebase --onto origin/main <old base commit>`.
