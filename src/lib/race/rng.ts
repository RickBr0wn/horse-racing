// Seeded pseudo-random generator (mulberry32). Same seed, same sequence, on
// the server and in every browser, so all screens build an identical race.
export type Rng = () => number

export function createRng(seed: number): Rng {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function pickWith<T>(rand: Rng, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)]
}

export function between(rand: Rng, min: number, max: number) {
  return min + rand() * (max - min)
}
