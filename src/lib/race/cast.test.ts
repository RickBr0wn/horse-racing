import { describe, expect, it } from "vitest"
import manifest from "./art-manifest.json"
import { CAST, artFor, artUrls, castMember, castStats, drawCast, hasArt } from "./cast"
import { createRng } from "./rng"
import { simulateStableRace, stableHistory } from "./simulate"
import { RUNNING_STYLES, STABLE_SIZE, STAMINAS } from "./stable"

const count = <T,>(xs: T[], x: T) => xs.filter((v) => v === x).length

describe("the cast", () => {
  it("has 20 characters with unique names and slugs that match the names", () => {
    expect(CAST).toHaveLength(20)
    expect(new Set(CAST.map((c) => c.name)).size).toBe(20)
    for (const c of CAST) expect(c.slug).toBe(c.name.toLowerCase().replace(/'/g, "").replace(/\s+/g, "-"))
  })

  it("represents every Running Style and Stamina, and every pairing of them", () => {
    for (const style of RUNNING_STYLES) expect(count(CAST.map((c) => c.runningStyle), style)).toBeGreaterThanOrEqual(6)
    for (const stamina of STAMINAS) expect(count(CAST.map((c) => c.stamina), stamina)).toBeGreaterThanOrEqual(6)
    const pairs = CAST.map((c) => `${c.runningStyle}/${c.stamina}`)
    for (const style of RUNNING_STYLES) {
      for (const stamina of STAMINAS) {
        const n = count(pairs, `${style}/${stamina}`)
        expect(n, `${style}/${stamina}`).toBeGreaterThanOrEqual(2)
        expect(n, `${style}/${stamina}`).toBeLessThanOrEqual(3)
      }
    }
  })

  it("every joke line is short and has no em dash", () => {
    for (const c of CAST) {
      expect(c.joke).not.toContain("—")
      expect(c.joke.length).toBeLessThanOrEqual(80)
    }
  })

  it("every processed horse belongs to the cast", () => {
    const slugs = new Set(CAST.map((c) => c.slug))
    for (const h of manifest.horses) expect(slugs.has(h.slug), h.slug).toBe(true)
  })

  it("looks characters and art up by name, and copes with names from before the cast", () => {
    expect(castMember("Iron Duke")?.runningStyle).toBe("closer")
    expect(castMember("Dark Storm")).toBeNull()
    expect(artFor("Dark Storm")).toBeNull()
    const withArt = CAST.find(hasArt)
    if (withArt) expect(artFor(withArt.name)?.run).toMatch(/\.webp$/)
  })
})

it("lists every image a Field needs for preloading, skipping characters without art", () => {
  const withArt = CAST.find(hasArt)
  const without = CAST.find((c) => !hasArt(c))
  const urls = artUrls([withArt?.name, without?.name, "Dark Storm"].filter((n): n is string => !!n))
  expect(urls.length).toBe(withArt ? (artFor(withArt.name)!.cloth ? 3 : 2) : 0)
  for (const u of urls) expect(u).toMatch(/^\/art\/stable\/.+\.webp$/)
})

describe("drawing tonight's Stable", () => {
  it("draws 16 different characters", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const drawn = drawCast(createRng(seed))
      expect(drawn).toHaveLength(STABLE_SIZE)
      expect(new Set(drawn.map((c) => c.name)).size).toBe(STABLE_SIZE)
    }
  })

  it("always includes every character with art when there are 16 or fewer", () => {
    const art = CAST.filter(hasArt).map((c) => c.name)
    for (let seed = 1; seed <= 50; seed++) {
      const drawn = drawCast(createRng(seed)).map((c) => c.name)
      for (const name of art.slice(0, STABLE_SIZE)) expect(drawn).toContain(name)
    }
  })

  it("varies who fills the remaining places", () => {
    const fills = new Set<string>()
    for (let seed = 1; seed <= 50; seed++) fills.add(drawCast(createRng(seed)).map((c) => c.name).sort().join())
    expect(fills.size).toBeGreaterThan(1)
  })

  it("keeps Running Style and Stamina fixed across Games, while Going and ability change", () => {
    const games = [1, 2, 3, 4].map((seed) => castStats(createRng(seed), CAST))
    for (let i = 0; i < CAST.length; i++) {
      for (const g of games) {
        expect(g[i].runningStyle).toBe(CAST[i].runningStyle)
        expect(g[i].stamina).toBe(CAST[i].stamina)
      }
    }
    expect(new Set(games.map((g) => g.map((h) => h.preferredGoing).join())).size).toBeGreaterThan(1)
    expect(new Set(games.map((g) => g[0].ability)).size).toBe(4)
  })
})

describe("fairness of the fixed cast", () => {
  it("no character is a lock or a no-hoper over many nights", () => {
    const wins: Record<string, number> = {}
    const runs: Record<string, number> = {}
    for (let night = 1; night <= 400; night++) {
      const rand = createRng(night)
      const stable = castStats(rand, CAST).map((h, i) => ({ id: `s${i}`, ...h }))
      const done: { status: string; horses: unknown }[] = []
      for (let r = 0; r < 6; r++) {
        const sim = simulateStableRace(stable, stableHistory(done), night * 10 + r)
        for (const h of sim.horses) {
          runs[h.name] = (runs[h.name] ?? 0) + 1
          if (h.finishPosition === 1) wins[h.name] = (wins[h.name] ?? 0) + 1
        }
        done.push({ status: "COMPLETE", horses: sim })
      }
    }
    // An even share is 1 win in 8 runs. Fixed stats tilt that (0.77x to 1.22x when
    // written), but nobody should be a lock or a no-hoper.
    for (const c of CAST) {
      const rate = (wins[c.name] ?? 0) / runs[c.name]
      expect(rate, c.name).toBeGreaterThan(0.125 * 0.7)
      expect(rate, c.name).toBeLessThan(0.125 * 1.4)
    }
  })
})
