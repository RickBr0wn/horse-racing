export type Horse = {
  id: string
  name: string
  colour: string       // hex colour for the track lane
  odds: string         // fractional display e.g. "4/1"
  decimalOdds: number  // for payout calculations
  finishPosition: number | null  // null until race is complete
}

export type CommentaryLine = {
  time: number  // 0–1, fraction of total race duration
  text: string
}

// Per-horse checkpoints at 0%, 20%, 40%, 60%, 80%, 100% of the race
// Each value is 0–1 (fraction of track covered). Used to drive the CSS animation.
export type AnimationData = Record<string, number[]>

export type RaceSimulation = {
  horses: Horse[]
  finishOrder: string[]     // horse IDs, 1st to last
  commentary: CommentaryLine[]
  animationData: AnimationData
}
