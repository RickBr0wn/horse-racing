// Plain-words text for a horse's card. Pure, so the betting list and (later)
// the card deck say the same thing.
import { distanceFit, goingFit, type Conditions, type Going, type RunningStyle, type Stamina } from "./stable"

const STYLE_WORDS: Record<RunningStyle, string> = {
  "front-runner": "Front-runner",
  stalker: "Sits handy",
  closer: "Comes from behind",
}
const STAMINA_WORDS: Record<Stamina, string> = {
  sprinter: "Sprinter",
  "all-rounder": "All-rounder",
  stayer: "Stayer",
}
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function conditionsLine(c: Conditions) {
  return `${capitalise(c.going)} going · ${capitalise(c.distance)}`
}

// Last runs, newest last, like a racecard: "3-1-5". Empty before a first run.
export function formLine(form: number[] | undefined) {
  return form && form.length > 0 ? form.join("-") : "First run"
}

export type Fit = "suits" | "neutral" | "against"
const fit = (v: number): Fit => (v > 0 ? "suits" : v < 0 ? "against" : "neutral")

type CardHorse = { runningStyle?: RunningStyle; stamina?: Stamina; preferredGoing?: Going; form?: number[] }

// null for Races from before the Stable existed, which have no stats
export function describeHorse(h: CardHorse, c: Conditions | null | undefined) {
  if (!h.runningStyle || !h.stamina || !h.preferredGoing) return null
  const stats = { runningStyle: h.runningStyle, stamina: h.stamina, preferredGoing: h.preferredGoing }
  return {
    style: STYLE_WORDS[h.runningStyle],
    stamina: STAMINA_WORDS[h.stamina],
    likes: `Likes ${h.preferredGoing}`,
    form: formLine(h.form),
    goingFit: c ? fit(goingFit(stats, c)) : ("neutral" as Fit),
    distanceFit: c ? fit(distanceFit(stats, c)) : ("neutral" as Fit),
  }
}

export const STYLE_ICON: Record<RunningStyle, string> = { "front-runner": "⚡", stalker: "🎯", closer: "🌪️" }

// One line from the tipster on the back of the card
export function tipFor(going: Fit, distance: Fit) {
  if (going === "suits" && distance === "suits") return "Ground and trip both suit. One to watch."
  if (going === "suits" && distance === "against") return "Loves the ground, but the trip's wrong."
  if (going === "against" && distance === "suits") return "Right trip, wrong ground."
  if (going === "suits") return "Loves today's ground."
  if (distance === "suits") return "Today's trip is right up their street."
  if (going === "against" && distance === "against") return "Up against it today. Needs a miracle."
  if (going === "against") return "Won't enjoy this ground."
  if (distance === "against") return "Wrong trip for this one."
  return "Nothing for or against. Form is your guide."
}
