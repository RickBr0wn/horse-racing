// The one place sound is played. A single AudioContext per tab, created on the
// first tap (browsers refuse to make noise before someone touches the page).
//
// Three layers:
//   crowd   a looped bed of filtered noise, heard only over the closing
//           stages of a Race (crowdExcitement()), silent the rest of the time
//   hooves  thuds scheduled a little ahead of time at hoofRate()
//   sfx     one-off sounds from synth.ts (bell, roar, ching, fanfare...)
// plus the commentator, who reads the race commentary aloud (voice.ts).
import { GALLOP_BEATS, SFX, hoofHit, noiseBuffer, type Sfx } from "./synth"
import { crowdExcitement, cuesBetween, hoofRate } from "./score"
import { primeSpeech, speak, stopSpeaking } from "./voice"
import type { RacePlan } from "@/lib/race/race-plan"

const STORAGE_KEY = "race-night:sound"
const LOOKAHEAD = 0.12 // seconds of hooves scheduled ahead of the clock

type Listener = () => void

class SoundEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private crowdLow: GainNode | null = null
  private crowdHigh: GainNode | null = null
  private crowdFilter: BiquadFilterNode | null = null
  private hooves: GainNode | null = null
  private nextStride = 0
  private lastT = 0
  private listeners = new Set<Listener>()
  private on = false

  // Whether the Player has sound turned on. Remembered per device.
  isOn() {
    return this.on
  }

  // Read the saved choice. Phones default to off: a room of phones all
  // cheering a moment apart from the TV sounds awful.
  restore(defaultOn: boolean) {
    if (typeof window === "undefined") return
    const saved = load()
    this.on = saved === null ? defaultOn : saved === "on"
    this.emit()
  }

  // Needs a tap the first time each load, so call it from a click handler.
  async enable() {
    this.on = true
    save("on")
    // Still inside the tap: iOS only lets speech start from a gesture
    primeSpeech()
    this.ensureContext()
    await this.ctx?.resume()
    this.emit()
  }

  disable() {
    this.on = false
    save("off")
    this.setCrowd(0, 0.3)
    stopSpeaking()
    void this.ctx?.suspend()
    this.emit()
  }

  // True when sound is on but the browser is still waiting for a tap
  needsTap() {
    return this.on && (!this.ctx || this.ctx.state !== "running")
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  play(name: Sfx) {
    const ctx = this.live()
    if (!ctx || !this.master) return
    SFX[name](ctx, this.master, ctx.currentTime + 0.01)
  }

  // A commentary line, read aloud
  say(text: string, excited: boolean) {
    if (!this.live()) return
    speak(text, excited)
  }

  // Fade the crowd out. Between Races the room is silent: a constant bed of
  // noise wore people out in play-testing.
  quietCrowd() {
    if (!this.live()) return
    this.setCrowd(0, 1.5)
  }

  // Called every animation frame during a Race with the race clock
  race(plan: RacePlan, t: number) {
    const ctx = this.live()
    if (!ctx || !this.master) {
      this.lastT = t
      return
    }
    for (const cue of cuesBetween(this.lastT, t)) {
      if (cue === "off") this.play("bell")
      if (cue === "finish") this.play("finish")
    }
    this.lastT = t
    this.setCrowd(crowdExcitement(plan, t), 0.25)
    this.scheduleHooves(ctx, hoofRate(plan, t), plan.finishOrder.length)
  }

  // A new Race (or a rejoin mid-Race): start the clock and the hooves afresh
  resetRace(t: number) {
    this.lastT = t
    this.nextStride = 0
  }

  private scheduleHooves(ctx: AudioContext, rate: number, fieldSize: number) {
    if (!this.hooves) return
    if (rate <= 0) {
      this.nextStride = 0
      return
    }
    const now = ctx.currentTime
    if (this.nextStride < now) this.nextStride = now + 0.02
    const stride = 1 / rate
    // A field of horses: each beat is a little cluster of hits
    const peak = 0.18 + 0.02 * Math.min(8, fieldSize)
    while (this.nextStride < now + LOOKAHEAD) {
      for (const beat of GALLOP_BEATS) {
        const at = this.nextStride + beat * stride
        hoofHit(ctx, this.hooves, at, peak)
        hoofHit(ctx, this.hooves, at + 0.018 + Math.random() * 0.02, peak * 0.6)
      }
      this.nextStride += stride
    }
  }

  private setCrowd(excitement: number, seconds: number) {
    const ctx = this.ctx
    if (!ctx || !this.crowdLow || !this.crowdHigh || !this.crowdFilter) return
    const now = ctx.currentTime
    const x = Math.max(0, Math.min(1, excitement))
    // The low band arrives first; the shouting only as it builds
    this.crowdLow.gain.setTargetAtTime(0.5 * x, now, seconds / 3)
    this.crowdHigh.gain.setTargetAtTime(0.45 * x * x * x, now, seconds / 3)
    this.crowdFilter.frequency.setTargetAtTime(500 + 900 * x, now, seconds / 3)
  }

  // The context, if sound is on and the browser allows it
  private live(): AudioContext | null {
    if (!this.on || !this.ctx || this.ctx.state !== "running") return null
    return this.ctx
  }

  private ensureContext() {
    if (this.ctx) return
    const ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = 0.8
    // A gentle limiter so the roar on the line can't clip a TV's speakers
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.ratio.value = 8
    master.connect(limiter).connect(ctx.destination)

    // Crowd: two loops of the same noise, offset so they don't phase, shaped
    // into a murmur (low band, slowly wobbling) and shouting (higher band).
    const noise = noiseBuffer(ctx)
    const low = ctx.createBufferSource()
    low.buffer = noise
    low.loop = true
    const lowFilter = ctx.createBiquadFilter()
    lowFilter.type = "bandpass"
    lowFilter.frequency.value = 500
    lowFilter.Q.value = 0.7
    const wobble = ctx.createOscillator()
    const wobbleDepth = ctx.createGain()
    wobble.frequency.value = 0.35
    // The level (crowdLow) feeds a wobble stage, so the wobble scales with
    // the level and a silent crowd is truly silent
    const crowdLow = ctx.createGain()
    crowdLow.gain.value = 0
    const wobbleStage = ctx.createGain()
    wobbleStage.gain.value = 1
    wobbleDepth.gain.value = 0.18
    wobble.connect(wobbleDepth).connect(wobbleStage.gain)
    low.connect(lowFilter).connect(crowdLow).connect(wobbleStage).connect(master)

    const high = ctx.createBufferSource()
    high.buffer = noise
    high.loop = true
    high.playbackRate.value = 1.13
    const highFilter = ctx.createBiquadFilter()
    highFilter.type = "bandpass"
    highFilter.frequency.value = 1800
    highFilter.Q.value = 0.9
    const crowdHigh = ctx.createGain()
    crowdHigh.gain.value = 0
    high.connect(highFilter).connect(crowdHigh).connect(master)

    const hooves = ctx.createGain()
    hooves.gain.value = 0.9
    hooves.connect(master)

    low.start(0, 0)
    high.start(0, 0.7)
    wobble.start()

    this.ctx = ctx
    this.master = master
    this.crowdLow = crowdLow
    this.crowdHigh = crowdHigh
    this.crowdFilter = lowFilter
    this.hooves = hooves
    ctx.onstatechange = () => this.emit()
  }

  private emit() {
    for (const fn of this.listeners) fn()
  }
}

// Storage can be blocked (strict cookie settings): sound still works, it
// just won't remember the choice
function load(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}
function save(value: "on" | "off") {
  try {
    window.localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // not remembered
  }
}

// One per tab
export const sound = new SoundEngine()
