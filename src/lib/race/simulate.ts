import { nanoid } from "nanoid"
import { LANE_COLOURS } from "./names"
import { createRng } from "./rng"
import { isTiring } from "./race-plan"
import { pickScriptFor } from "./scripts"
import { makeConditions, pickField, priceField, runRace, type StableHorseStats } from "./stable"
import type { Horse, RaceSimulation } from "./types"

// A Race drawn from tonight's Stable. runs and form come from the Races
// already run this Game, keyed by Stable horse id. The same seed always gives
// the same Race.
export function simulateStableRace(
  stable: StableHorseStats[],
  history: { runs: Record<string, number>; form: Record<string, number[]> },
  seed: number = Math.floor(Math.random() * 2 ** 31),
): RaceSimulation {
  const rand = createRng(seed)
  const field = pickField(stable, history.runs, rand)
  const conditions = makeConditions(rand)
  const prices = priceField(field, conditions, rand)
  const order = runRace(field, conditions, rand)
  const colours = [...LANE_COLOURS].sort(() => rand() - 0.5)

  // Runner ids are per Race, like before; stableHorseId links back to the Stable
  const runnerId = Object.fromEntries(field.map((h) => [h.id, nanoid(8)]))
  const horses: Horse[] = field.map((h, i) => ({
    id: runnerId[h.id],
    name: h.name,
    colour: colours[i % colours.length],
    odds: prices[i].odds,
    decimalOdds: prices[i].decimalOdds,
    finishPosition: order.indexOf(h.id) + 1,
    stableHorseId: h.id,
    runningStyle: h.runningStyle,
    stamina: h.stamina,
    preferredGoing: h.preferredGoing,
    form: history.form[h.id] ?? [],
  }))

  const finishOrder = order.map((id) => runnerId[id])
  const styleByRank = order.map((id) => field.find((h) => h.id === id)!.runningStyle)
  const scriptSeed = Math.floor(rand() * 2 ** 31)
  const tiringByRank = order.map((id) => isTiring(field.find((h) => h.id === id)!.stamina, conditions.distance))
  const script = pickScriptFor(createRng(scriptSeed), styleByRank, tiringByRank).key
  return { horses, finishOrder, script, seed: scriptSeed, conditions }
}

// Runs and form for each Stable horse, from the Races already run this Game
export function stableHistory(races: { status: string; horses: unknown }[]) {
  const runs: Record<string, number> = {}
  const form: Record<string, number[]> = {}
  for (const race of races) {
    const sim = race.horses as RaceSimulation
    for (const h of sim.horses) {
      if (!h.stableHorseId) continue
      runs[h.stableHorseId] = (runs[h.stableHorseId] ?? 0) + 1
      if (race.status === "COMPLETE" && h.finishPosition) (form[h.stableHorseId] ??= []).push(h.finishPosition)
    }
  }
  return { runs, form }
}
