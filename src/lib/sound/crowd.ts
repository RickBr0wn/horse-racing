// The crowd: real recordings of people cheering, because synthesised noise
// sounded like static. Two loops run from the moment sound starts, silent
// until a Race's closing stages turn them up (see crowdMix in score.ts), plus
// a one-off burst as the field crosses the line.
//
// Recordings: "Free Crowd Cheering Sounds" by Gregor Quendel, CC BY 4.0,
// https://opengameart.org/content/free-crowd-cheering-sounds (see CREDITS.md).
// Converted to AAC, otherwise unchanged.
import { crowdMix } from "./score"

const FILES = {
  soft: "/sounds/crowd-soft.m4a",
  strong: "/sounds/crowd-strong.m4a",
  finish: "/sounds/crowd-finish.m4a",
} as const

// AAC adds a few milliseconds of silence at each end. Looping over it would
// leave a gap, so the loops skip this much at both ends.
const LOOP_TRIM = 0.08

export class Crowd {
  private soft: GainNode
  private strong: GainNode
  private finishBuffer: AudioBuffer | null = null

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
  ) {
    this.soft = ctx.createGain()
    this.strong = ctx.createGain()
    this.soft.gain.value = 0
    this.strong.gain.value = 0
    this.soft.connect(out)
    this.strong.connect(out)
    void this.load()
  }

  // Ease each layer towards the mix for this excitement (0..1)
  set(excitement: number, seconds: number) {
    const { soft, strong } = crowdMix(excitement)
    const now = this.ctx.currentTime
    this.soft.gain.setTargetAtTime(soft, now, seconds / 3)
    this.strong.gain.setTargetAtTime(strong, now, seconds / 3)
  }

  // The roar as they cross the line: full straight away, dying off as the
  // horses pull up
  finish() {
    if (!this.finishBuffer) return
    const at = this.ctx.currentTime + 0.01
    const src = this.ctx.createBufferSource()
    src.buffer = this.finishBuffer
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(0.6, at + 0.15)
    g.gain.setValueAtTime(0.6, at + 2.5)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 8)
    src.connect(g).connect(this.out)
    src.start(at)
    src.stop(at + 8.1)
  }

  // Fetch and decode the three recordings. If one fails (offline, blocked)
  // that layer just stays silent: there's no noise fallback on purpose.
  private async load() {
    const [soft, strong, finish] = await Promise.all([
      decode(this.ctx, FILES.soft),
      decode(this.ctx, FILES.strong),
      decode(this.ctx, FILES.finish),
    ])
    if (soft) this.loop(soft, this.soft, 0)
    // Start the strong loop partway in, so the two never line up
    if (strong) this.loop(strong, this.strong, strong.duration / 2)
    this.finishBuffer = finish
  }

  private loop(buffer: AudioBuffer, gain: GainNode, offset: number) {
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    src.loopStart = LOOP_TRIM
    src.loopEnd = buffer.duration - LOOP_TRIM
    src.connect(gain)
    src.start(0, Math.max(LOOP_TRIM, offset))
  }
}

async function decode(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    return await ctx.decodeAudioData(await res.arrayBuffer())
  } catch {
    return null
  }
}
