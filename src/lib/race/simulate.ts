import { nanoid } from "nanoid"
import { HORSE_NAMES, LANE_COLOURS } from "./names"
import { generateCommentary } from "./commentary"
import type { Horse, AnimationData, RaceSimulation } from "./types"

// Predefined fractional odds mapped to decimal equivalents
const FAVOURITE_ODDS: [string, number][] = [
  ["2/1", 3], ["5/2", 3.5], ["3/1", 4], ["7/2", 4.5], ["4/1", 5],
]
const CONTENDER_ODDS: [string, number][] = [
  ["5/1", 6], ["11/2", 6.5], ["6/1", 7], ["13/2", 7.5], ["7/1", 8], ["8/1", 9],
]
const OUTSIDER_ODDS: [string, number][] = [
  ["10/1", 11], ["12/1", 13], ["14/1", 15], ["16/1", 17],
  ["20/1", 21], ["25/1", 26], ["33/1", 34],
]

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function assignOdds(count: number): [string, number][] {
  const result: [string, number][] = []
  result.push(pick(FAVOURITE_ODDS))
  const contenderCount = count <= 6 ? 2 : 3
  for (let i = 0; i < contenderCount; i++) result.push(pick(CONTENDER_ODDS))
  while (result.length < count) result.push(pick(OUTSIDER_ODDS))
  return shuffle(result).slice(0, count)
}

function weightedFinishOrder(horses: Horse[]): string[] {
  const order: string[] = []
  const remaining = [...horses]

  while (remaining.length > 0) {
    const totalWeight = remaining.reduce((sum, h) => sum + 1 / h.decimalOdds, 0)
    let r = Math.random() * totalWeight
    let picked = remaining[remaining.length - 1]
    for (const horse of remaining) {
      r -= 1 / horse.decimalOdds
      if (r <= 0) { picked = horse; break }
    }
    order.push(picked.id)
    remaining.splice(remaining.indexOf(picked), 1)
  }

  return order
}

function generateAnimationData(horses: Horse[], finishOrder: string[]): AnimationData {
  const data: AnimationData = {}

  for (const horse of horses) {
    const rank = finishOrder.indexOf(horse.id)
    // Winner (rank 0) = position 1.0 at finish; last place = position near 0
    const finalPosition = 1 - rank / horses.length

    const checkpoints = [0]
    for (let i = 1; i <= 4; i++) {
      const progress = i / 5
      const expected = finalPosition * progress
      const noise = (Math.random() - 0.5) * 0.25
      checkpoints.push(Math.max(0.02, Math.min(0.97, expected + noise)))
    }
    checkpoints.push(finalPosition)
    data[horse.id] = checkpoints
  }

  return data
}

export function simulateRace(usedNames: string[] = []): RaceSimulation {
  const available = HORSE_NAMES.filter((n) => !usedNames.includes(n))
  const pool = available.length >= 8 ? available : HORSE_NAMES
  const names = shuffle(pool).slice(0, 8)
  const colours = shuffle([...LANE_COLOURS])
  const oddsAssignments = assignOdds(8)

  const horses: Horse[] = names.map((name, i) => ({
    id: nanoid(8),
    name,
    colour: colours[i],
    odds: oddsAssignments[i][0],
    decimalOdds: oddsAssignments[i][1],
    finishPosition: null,
  }))

  const finishOrder = weightedFinishOrder(horses)

  const horsesWithPositions = horses.map((h) => ({
    ...h,
    finishPosition: finishOrder.indexOf(h.id) + 1,
  }))

  const commentary = generateCommentary(horsesWithPositions, finishOrder)
  const animationData = generateAnimationData(horsesWithPositions, finishOrder)

  return { horses: horsesWithPositions, finishOrder, commentary, animationData }
}
