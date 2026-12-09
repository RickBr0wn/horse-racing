"use client"

// The sounds between Races, keyed off the room's phase. Only a change of
// phase makes a sound: loading or refreshing into a phase is silent.
import { useEffect, useRef } from "react"
import { sound } from "./engine"

export function usePhaseSounds(phase: string) {
  const previous = useRef(phase)
  useEffect(() => {
    if (previous.current === phase) return
    previous.current = phase
    if (phase === "betting-open") {
      sound.play("ding")
      sound.ambience("murmur")
    } else if (phase === "betting-closed") {
      sound.play("ding")
    } else if (phase === "results") {
      sound.ambience("murmur")
    } else if (phase === "winner") {
      sound.play("fanfare")
    } else if (phase === "standings") {
      sound.ambience("quiet")
    }
  }, [phase])
}
