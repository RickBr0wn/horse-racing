// The fixed cast: 20 characters, each with the same Running Style and Stamina
// every night, so Players learn them. Each Game's Stable draws 16. Ability,
// consistency and favourite Going stay random per Game (ADR 0003).
//
// Art: characters with processed art (src/lib/race/art-manifest.json, built
// by `pnpm art`) are drawn first. The rest use the SVG placeholder.
import artManifest from "./art-manifest.json"
import type { Rng } from "./rng"
import { GOINGS, STABLE_SIZE, type RunningStyle, type Stamina, type StableHorseStats } from "./stable"

export type CastMember = {
  slug: string
  name: string
  coat: string
  accessory: string
  personality: string
  joke: string
  runningStyle: RunningStyle
  stamina: Stamina
}

// Spread so every Running Style and every Stamina has 6 or 7 characters, and
// every pairing of the two appears 2 or 3 times (pinned in cast.test.ts).
export const CAST: CastMember[] = [
  { slug: "copper-kettle", name: "Copper Kettle", coat: "chestnut", accessory: "yellow knitted scarf", personality: "cheerful show-off",
    joke: "Always first out of the stalls. Always waves to the crowd.", runningStyle: "front-runner", stamina: "all-rounder" },
  { slug: "silver-arrow", name: "Silver Arrow", coat: "dappled grey", accessory: "red sweatband", personality: "earnest gym fanatic",
    joke: "Did leg day. Every day. Including race day.", runningStyle: "stalker", stamina: "stayer" },
  { slug: "iron-duke", name: "Iron Duke", coat: "jet black", accessory: "monocle", personality: "posh, grumpy, lovable",
    joke: "Considers the first half of a race rather vulgar.", runningStyle: "closer", stamina: "stayer" },
  { slug: "lady-fortune", name: "Lady Fortune", coat: "snow white, lilac mane", accessory: "pearl necklace", personality: "glamorous diva",
    joke: "Will not run in the rain. Will absolutely run for a photographer.", runningStyle: "stalker", stamina: "sprinter" },
  { slug: "midnight-thunder", name: "Midnight Thunder", coat: "black, white blaze", accessory: "sunglasses", personality: "far too cool",
    joke: "Doesn't hurry. Arrives exactly when he means to.", runningStyle: "closer", stamina: "sprinter" },
  { slug: "hay-there", name: "Hay There", coat: "palomino", accessory: "straw hat", personality: "laid-back farm lad",
    joke: "Wakes up halfway round and thinks, go on then.", runningStyle: "closer", stamina: "all-rounder" },
  { slug: "mane-attraction", name: "Mane Attraction", coat: "chestnut, huge blonde mane", accessory: "flower behind ear", personality: "vain",
    joke: "Leads from the front so the cameras get her good side.", runningStyle: "front-runner", stamina: "sprinter" },
  { slug: "gallop-poll", name: "Gallop Poll", coat: "bay", accessory: "round reading glasses", personality: "nerdy number cruncher",
    joke: "Has calculated the optimal moment to strike. Has a spreadsheet.", runningStyle: "stalker", stamina: "all-rounder" },
  { slug: "neigh-sayer", name: "Neigh Sayer", coat: "blue roan", accessory: "flat cap", personality: "grumbling pessimist",
    joke: "Says he's got no chance. Says that every time.", runningStyle: "stalker", stamina: "stayer" },
  { slug: "mince-pie-runner", name: "Mince Pie Runner", coat: "liver chestnut, white socks", accessory: "red and white bobble hat", personality: "always eating",
    joke: "Finds a second wind. Usually after a snack.", runningStyle: "closer", stamina: "all-rounder" },
  { slug: "christmas-cracker", name: "Christmas Cracker", coat: "brown and white patches", accessory: "paper party crown", personality: "party animal",
    joke: "Goes off with a bang. The joke inside is not great.", runningStyle: "front-runner", stamina: "sprinter" },
  { slug: "mulled-wine", name: "Mulled Wine", coat: "dark bay", accessory: "burgundy velvet bow tie", personality: "smooth charmer",
    joke: "Sits just behind the leader, smiling. Warms up nicely.", runningStyle: "stalker", stamina: "all-rounder" },
  { slug: "turkey-trot", name: "Turkey Trot", coat: "dun", accessory: "spotted bandana", personality: "scatterbrain",
    joke: "Sets off like a rocket. Forgets why. Remembers in time.", runningStyle: "front-runner", stamina: "stayer" },
  { slug: "jingle-legs", name: "Jingle Legs", coat: "cream", accessory: "jingle bell collar", personality: "gangly, all legs",
    joke: "Takes a while to get all four legs going the same way.", runningStyle: "closer", stamina: "stayer" },
  { slug: "snowflake", name: "Snowflake", coat: "pure white", accessory: "ice blue earmuffs", personality: "shy",
    joke: "Hides at the back. Then quietly wins. Then apologises.", runningStyle: "closer", stamina: "sprinter" },
  { slug: "champagne-charlie", name: "Champagne Charlie", coat: "champagne gold", accessory: "tiny top hat", personality: "flash",
    joke: "Pops early and fizzes all the way round.", runningStyle: "front-runner", stamina: "all-rounder" },
  { slug: "red-baron", name: "Red Baron", coat: "deep red chestnut", accessory: "leather flying cap and goggles", personality: "daredevil",
    joke: "Has never once looked behind him.", runningStyle: "front-runner", stamina: "stayer" },
  { slug: "ruby-tuesday", name: "Ruby Tuesday", coat: "strawberry roan", accessory: "big red bow", personality: "sweet but fierce",
    joke: "Lovely in the paddock. Do not get in her way.", runningStyle: "stalker", stamina: "sprinter" },
  { slug: "black-magic", name: "Black Magic", coat: "black, purple mane", accessory: "magician's cape", personality: "mysterious",
    joke: "Appears at your shoulder. Nobody saw how.", runningStyle: "stalker", stamina: "all-rounder" },
  { slug: "highland-fling", name: "Highland Fling", coat: "shaggy grey", accessory: "tartan beret", personality: "dancer",
    joke: "Can't help dancing out in front. Light on her feet, short on breath.", runningStyle: "front-runner", stamina: "sprinter" },
]

export type HorseArt = { run: string; portrait: string; cloth: string | null; clothCentre: { x: number; y: number } | null }

const ART: Record<string, HorseArt> = Object.fromEntries(
  artManifest.horses.map((h) => [h.slug, { run: h.run, portrait: h.portrait, cloth: h.cloth, clothCentre: h.clothCentre }]),
)
const BY_NAME: Record<string, CastMember> = Object.fromEntries(CAST.map((c) => [c.name, c]))

export const hasArt = (c: CastMember) => c.slug in ART

// Stored Stables keep only the name, so everything else is looked up by it.
// null for names from before the fixed cast.
export const castMember = (name: string): CastMember | null => BY_NAME[name] ?? null
export const artFor = (name: string): HorseArt | null => {
  const c = BY_NAME[name]
  return c ? ART[c.slug] ?? null : null
}

// Tonight's 16: everyone with art first (in random order), then a random
// fill from those still waiting for art.
export function drawCast(rand: Rng, size: number = STABLE_SIZE): CastMember[] {
  const shuffled = CAST.map((c) => ({ c, key: rand() })).sort((a, b) => a.key - b.key).map(({ c }) => c)
  return [...shuffled.filter(hasArt), ...shuffled.filter((c) => !hasArt(c))].slice(0, size)
}

// Stats for tonight's Stable. Running Style and Stamina come from the cast;
// favourite Going, ability and consistency are fresh each Game.
export function castStats(rand: Rng, members: CastMember[]): Omit<StableHorseStats, "id">[] {
  return members.map((c) => ({
    name: c.name,
    runningStyle: c.runningStyle,
    stamina: c.stamina,
    preferredGoing: GOINGS[Math.floor(rand() * GOINGS.length)],
    ability: rand(),
    consistency: 0.75 + rand() * 0.5,
  }))
}

// Every image a set of horses needs, for preloading before the race starts
export function artUrls(names: string[]): string[] {
  return names.flatMap((name) => {
    const art = artFor(name)
    return art ? [art.run, art.portrait, ...(art.cloth ? [art.cloth] : [])] : []
  })
}
