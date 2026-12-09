"use client"

// Sound on or off for this screen. Browsers won't play anything until the
// page has been tapped, so when sound is on but still blocked the button says
// "Tap for sound" and the tap itself unlocks it.
import { useEffect, useSyncExternalStore } from "react"
import { sound } from "@/lib/sound/engine"

type Props = {
  defaultOn: boolean // the TV starts on; phones start off
  big?: boolean // TV sizing
  compact?: boolean // icon only, for a crowded phone header
}

const subscribe = (fn: () => void) => sound.subscribe(fn)
const snapshot = () => (sound.isOn() ? (sound.needsTap() ? "blocked" : "on") : "off")
const serverSnapshot = () => "off"

export default function SoundToggle({ defaultOn, big, compact }: Props) {
  useEffect(() => sound.restore(defaultOn), [defaultOn])
  const state = useSyncExternalStore(subscribe, snapshot, serverSnapshot)

  const label = state === "on" ? "Sound on" : state === "blocked" ? "Tap for sound" : "Sound off"
  const icon = state === "on" ? "🔊" : "🔇"
  if (compact) {
    return (
      <button
        type="button"
        aria-pressed={state === "on"}
        aria-label={label}
        title={label}
        onClick={() => (state === "on" ? sound.disable() : void sound.enable())}
        className={`inline-grid place-items-center min-h-11 min-w-11 rounded-full transition-colors cursor-pointer ${
          state === "blocked" ? "bg-amber-400 hover:bg-amber-300" : "bg-white/15 hover:bg-white/25"
        }`}
      >
        <span aria-hidden>{icon}</span>
      </button>
    )
  }
  return (
    <button
      type="button"
      aria-pressed={state === "on"}
      onClick={() => (state === "on" ? sound.disable() : void sound.enable())}
      className={`inline-flex items-center gap-2 rounded-xl transition-colors cursor-pointer ${
        state === "blocked" ? "bg-amber-400 text-emerald-950 font-bold hover:bg-amber-300" : "bg-white/10 text-white hover:bg-white/20"
      } ${big ? "min-h-11 px-[1.2vw] py-[0.8vh] text-[clamp(1rem,1.4vw,1.8rem)]" : "min-h-11 px-3 text-sm"}`}
    >
      <span aria-hidden>{icon}</span>
      {label}
    </button>
  )
}
