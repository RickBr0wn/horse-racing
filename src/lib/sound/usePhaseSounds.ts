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
    // Whatever the crowd was doing, a new phase starts quiet. The Race itself
    // brings the crowd back in for the finish.
    sound.quietCrowd()
    if (phase === "betting-open" || phase === "betting-closed") {
      sound.play("ding")
    } else if (phase === "winner") {
      sound.play("fanfare")
    }
  }, [phase])
}
