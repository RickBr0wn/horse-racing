// Every sound in the game, made from oscillators and noise with the Web Audio
// API: no audio files to source, license or download. Each one-off sound is a
// function of (context, destination, start time) and returns its length, so
// the same code plays live on the TV or renders offline in a test.
//
// To swap one for a real recording later, replace its entry in SFX with a
// function that plays an AudioBuffer: nothing else needs to change.

export type Sfx = "pip" | "bell" | "finish" | "ching" | "ding" | "fanfare"

type Synth = (ctx: BaseAudioContext, out: AudioNode, at: number) => number

// A short burst of envelope: attack to peak, exponential fall to silence
function envelope(g: GainNode, at: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(peak, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
}

function tone(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, type: OscillatorType, peak: number, decay: number, attack = 0.005) {
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  envelope(g, at, peak, attack, decay)
  osc.connect(g).connect(out)
  osc.start(at)
  osc.stop(at + attack + decay + 0.05)
}

// A struck bell: frequency modulation with an inharmonic ratio, the classic
// recipe for metal. The brightness dies away faster than the note.
function bellStrike(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, peak: number, decay: number) {
  const carrier = ctx.createOscillator()
  const mod = ctx.createOscillator()
  const modDepth = ctx.createGain()
  const g = ctx.createGain()
  carrier.frequency.value = freq
  mod.frequency.value = freq * 1.41
  modDepth.gain.setValueAtTime(freq * 2.2, at)
  modDepth.gain.exponentialRampToValueAtTime(freq * 0.1, at + decay * 0.6)
  mod.connect(modDepth).connect(carrier.frequency)
  envelope(g, at, peak, 0.002, decay)
  carrier.connect(g).connect(out)
  for (const o of [carrier, mod]) {
    o.start(at)
    o.stop(at + decay + 0.1)
  }
}

let noiseCache: WeakMap<BaseAudioContext, AudioBuffer> = new WeakMap()
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseCache.get(ctx)
  if (cached) return cached
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  // Fixed seed: the same hiss every time, so tests are repeatable
  let seed = 12345
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    data[i] = (seed / 0x7fffffff) * 2 - 1
  }
  noiseCache.set(ctx, buffer)
  return buffer
}
// Tests make many offline contexts; let them start clean
export function resetNoiseCache() {
  noiseCache = new WeakMap()
}

export const SFX: Record<Sfx, Synth> = {
  // Countdown: 3, 2, 1
  pip: (ctx, out, at) => {
    tone(ctx, out, at, 880, "sine", 0.35, 0.16)
    return 0.2
  },

  // The off: a racecourse bell ringing hard for a second
  bell: (ctx, out, at) => {
    for (let i = 0; i < 10; i++) bellStrike(ctx, out, at + i * 0.085, 1250, 0.28, 0.35)
    return 10 * 0.085 + 0.4
  },

  // The line: a burst of cheering on top of the crowd's own roar
  finish: (ctx, out, at) => {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer(ctx)
    src.loop = true
    const hp = ctx.createBiquadFilter()
    hp.type = "bandpass"
    hp.frequency.value = 1400
    hp.Q.value = 0.5
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(0.55, at + 0.12)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 3)
    src.connect(hp).connect(g).connect(out)
    src.start(at)
    src.stop(at + 3.1)
    return 3.1
  },

  // A Bet placed: two coins
  ching: (ctx, out, at) => {
    for (const [offset, f] of [[0, 1568], [0.07, 2093]] as const) {
      tone(ctx, out, at + offset, f, "sine", 0.22, 0.45)
      tone(ctx, out, at + offset, f * 2.76, "sine", 0.06, 0.2)
    }
    return 0.6
  },

  // Betting opens or closes: a two-note ding-dong
  ding: (ctx, out, at) => {
    bellStrike(ctx, out, at, 784, 0.3, 1.2)
    bellStrike(ctx, out, at + 0.32, 622, 0.3, 1.4)
    return 1.8
  },

  // The winner revealed: a little brass call, then the held chord
  fanfare: (ctx, out, at) => {
    const lp = ctx.createBiquadFilter()
    lp.type = "lowpass"
    lp.frequency.value = 2400
    lp.connect(out)
    const brass = (time: number, freq: number, length: number, peak = 0.12) => {
      for (const type of ["sawtooth", "square"] as const) {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = type
        osc.frequency.setValueAtTime(freq, time)
        g.gain.setValueAtTime(0.0001, time)
        g.gain.exponentialRampToValueAtTime(peak, time + 0.03)
        g.gain.setValueAtTime(peak, time + length * 0.7)
        g.gain.exponentialRampToValueAtTime(0.0001, time + length)
        osc.connect(g).connect(lp)
        osc.start(time)
        osc.stop(time + length + 0.05)
      }
    }
    // G4 C5 E5 G5 ... then a C major chord
    const notes: [number, number][] = [[392, 0.14], [523, 0.14], [659, 0.14], [784, 0.42]]
    let time = at
    for (const [f, len] of notes) {
      brass(time, f, len)
      time += len + 0.02
    }
    for (const f of [523, 659, 784]) brass(time, f, 1.1, 0.08)
    return time - at + 1.15
  },
}

// One hoof striking turf: a dull thud plus a little scuff of noise
export function hoofHit(ctx: BaseAudioContext, out: AudioNode, at: number, peak: number) {
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.frequency.setValueAtTime(110, at)
  osc.frequency.exponentialRampToValueAtTime(48, at + 0.07)
  envelope(g, at, peak, 0.003, 0.08)
  osc.connect(g).connect(out)
  osc.start(at)
  osc.stop(at + 0.12)

  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  const lp = ctx.createBiquadFilter()
  lp.type = "lowpass"
  lp.frequency.value = 700
  const ng = ctx.createGain()
  envelope(ng, at, peak * 0.5, 0.002, 0.05)
  src.connect(lp).connect(ng).connect(out)
  src.start(at, Math.random() * 1.5)
  src.stop(at + 0.08)
}

// Where the four beats of a gallop stride fall, as a share of the stride
export const GALLOP_BEATS = [0, 0.13, 0.26, 0.41]
