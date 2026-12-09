// Placeholder cartoon looks, derived from the horse so every screen agrees.
// Replaced when the real character art and recurring cast arrive.
export type HorseLook = {
  vest: string
  shorts: string
  fur: string
  mane: string
  number: number
}

const FURS: [string, string][] = [
  ["#c68642", "#5a3216"], ["#8d5524", "#2b1608"], ["#e8c39e", "#b45309"], ["#9ca3af", "#374151"],
  ["#f5f5f4", "#a8a29e"], ["#6b3e26", "#1c1917"], ["#d6a77a", "#78350f"], ["#3f3f46", "#09090b"],
]
const SHORTS = ["#1e3a8a", "#111827", "#7c2d12", "#064e3b", "#831843", "#14532d", "#1f2937", "#fbbf24"]

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function lookFor(horse: { id: string; colour: string }, number: number): HorseLook {
  const h = hash(horse.id)
  const [fur, mane] = FURS[h % FURS.length]
  return { vest: horse.colour, shorts: SHORTS[(h >>> 8) % SHORTS.length], fur, mane, number }
}

// Dark text on light lane colours, white on dark ones (for the saddle number)
export function textOn(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? "#111827" : "#ffffff"
}
