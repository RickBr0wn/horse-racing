import type { Conditions, Going, RunningStyle, Stamina } from "./stable"

export type Horse = {
  id: string
  name: string
  colour: string       // vest colour on the track
  odds: string         // fractional display e.g. "4/1"
  decimalOdds: number  // for payout calculations
  finishPosition: number | null  // null until race is complete
  // Stable Races only. All visible on the card; hidden stats stay in the database.
  stableHorseId?: string
  runningStyle?: RunningStyle
  stamina?: Stamina
  preferredGoing?: Going
  form?: number[]      // finishing positions earlier tonight, oldest first
}

// Stored in Race.horses (JSON). finishOrder, script and seed are everything a
// client needs to rebuild the race animation (see race-plan.ts), so they are
// only sent when the race starts, after the Betting Window has closed.
export type RaceSimulation = {
  horses: Horse[]
  finishOrder: string[]     // horse IDs, 1st to last
  script?: string           // missing on Races created before Race Scripts existed
  seed?: number
  conditions?: Conditions   // Stable Races only: today's going and distance
}
