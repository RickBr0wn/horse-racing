// Commentary is derived from the Race Plan by watching the race unfold
// (lead changes, big movers, faders, markers, the finish), so it can never
// disagree with what is on screen. Seeded, so every screen gets the same lines.
import { createRng, pickWith } from "./rng"
import { advance, distanceAt, stateAt, type RacePlan } from "./race-plan"

export type CommentaryLine = {
  time: number // race units (see race-plan.ts)
  text: string
  tone: "normal" | "big" | "you"
}

const STEP_SECONDS = 1 / 30
const MIN_GAP_SECONDS = 1.6 // real seconds between ordinary lines

export function buildCommentary(plan: RacePlan, names: Record<string, string>): CommentaryLine[] {
  const rand = createRng(plan.seed ^ 0x9e3779b9)
  const pick = <T,>(items: readonly T[]) => pickWith(rand, items)
  const name = (id: string) => names[id] ?? "?"
  const winner = plan.finishOrder[0]
  // Stamina by horse id, so a fader or a stayer can be called for what it is
  const stamina = (id: string) => plan.staminas?.[plan.finishOrder.indexOf(id)] ?? null
  const off = pick(["AND THEY'RE OFF!", "THE STALLS FLY OPEN!", "THEY'RE AWAY!"])
  const lines: CommentaryLine[] = [
    {
      time: 0,
      text: plan.distance === "sprint"
        ? `${off} A sprint, so no hanging about!`
        : plan.distance === "marathon"
          ? `${off} A long way to go in this marathon.`
          : off,
      tone: "big",
    },
  ]

  let t = 0
  let clock = 0
  let lastLineAt = 0
  let leader = stateAt(plan, 0.001).sort((a, b) => a.rank - b.rank)[0].id
  const marks = new Set<string>()
  const lastMention: Record<string, number> = {}

  const say = (text: string, tone: CommentaryLine["tone"] = "normal", time = t) => {
    lines.push({ time, text, tone })
    lastLineAt = clock
  }

  while (t < 1) {
    t = advance(plan, t, STEP_SECONDS)
    clock += STEP_SECONDS
    if (t >= 1) break
    const states = stateAt(plan, t).sort((a, b) => a.rank - b.rank)
    const [first, second] = states
    const free = clock - lastLineAt >= MIN_GAP_SECONDS

    // Markers and the finale are always said
    if (!marks.has("neck") && first.d > 0.94 && first.d - second.d < 0.008) {
      marks.add("neck")
      say(`It's ${name(first.id)} and ${name(second.id)}, NECK AND NECK!`, "big")
      continue
    }
    if (!marks.has("half") && first.d > 0.5) {
      marks.add("half")
      say(`Halfway, and it's ${name(first.id)} from ${name(second.id)}.`)
      continue
    }
    if (!marks.has("furlong") && first.d > 0.82) {
      marks.add("furlong")
      say(pick(["Into the final furlong!", "Here they come, the business end!", "They're in the home straight!"]), "big")
      continue
    }

    // Lead change, with a margin so a wobble doesn't count
    if (first.id !== leader && first.d - second.d > 0.003) {
      leader = first.id
      if (free) {
        say(pick([`${name(first.id)} hits the front!`, `${name(first.id)} takes the lead!`, `And now it's ${name(first.id)} in front!`]))
        continue
      }
    }
    if (!free) continue

    const mover = states.find((h) => h.gained >= 2 && t > 0.3 && t - (lastMention[h.id] ?? -1) > 0.25)
    if (mover) {
      lastMention[mover.id] = t
      say(
        stamina(mover.id) === "stayer" && plan.distance === "marathon"
          ? pick([`${name(mover.id)} is staying on strongly. A real stayer!`, `The trip's playing to ${name(mover.id)}'s strengths!`])
          : pick([`${name(mover.id)} is FLYING on the outside!`, `Look at ${name(mover.id)} go!`, `${name(mover.id)} making a big move!`]),
      )
      continue
    }
    const fader = states.find((h) => h.gained <= -2 && h.rank >= 2 && t > 0.6 && t - (lastMention[h.id] ?? -1) > 0.3)
    if (fader) {
      lastMention[fader.id] = t
      say(
        stamina(fader.id) === "sprinter" && plan.distance !== "sprint"
          ? pick([`${name(fader.id)} is out of gas. Too far for a sprinter!`, `${name(fader.id)} has run out of stamina!`])
          : pick([`${name(fader.id)} is running out of puff!`, `${name(fader.id)} is going backwards!`]),
      )
    }
  }

  const margin = distanceAt(plan, winner, 1) - distanceAt(plan, plan.finishOrder[1], 1)
  say(
    margin < 0.006
      ? `PHOTO FINISH! ...and it's ${name(winner)} by a nose!`
      : `${name(winner).toUpperCase()} WINS IT!`,
    "big",
    1,
  )
  return lines
}

const ORDINAL = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"]

// Personal lines for the Player watching: their horse moving into a place,
// and how it finished.
export function yourHorseCommentary(plan: RacePlan, horseId: string, horseName: string): CommentaryLine[] {
  if (!plan.finishOrder.includes(horseId)) return []
  const lines: CommentaryLine[] = []
  let t = 0
  let clock = 0
  let lastAt = -10
  let prevRank: number | null = null
  while (t < 1) {
    t = advance(plan, t, STEP_SECONDS)
    clock += STEP_SECONDS
    const rank = stateAt(plan, t).find((h) => h.id === horseId)!.rank
    if (prevRank !== null && rank < prevRank && rank <= 2 && t > 0.4 && clock - lastAt > 2.5) {
      lines.push({ time: t, text: `${horseName} up to ${ORDINAL[rank]}. Come on!`, tone: "you" })
      lastAt = clock
    }
    prevRank = rank
  }
  const pos = plan.finishOrder.indexOf(horseId)
  lines.push({
    time: plan.finishTime[horseId] + 0.001,
    text: pos === 0
      ? `${horseName} WINS! Your Bet comes in! 🎉`
      : pos <= 2
        ? `${horseName} places ${ORDINAL[pos]}. Each-way pays out!`
        : `${horseName} finishes ${ORDINAL[pos] ?? `${pos + 1}th`}. Unlucky.`,
    tone: "you",
  })
  return lines
}
