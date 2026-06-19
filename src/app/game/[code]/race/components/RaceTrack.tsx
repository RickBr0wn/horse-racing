"use client"

import { useEffect, useRef, useState } from "react"

const CHECKPOINT_INTERVAL = 4000
const TOTAL_CHECKPOINTS = 5

type HorsePublic = {
  id: string
  name: string
  colour: string
  odds: string
}

type Props = {
  horses: HorsePublic[]
  animationData: Record<string, number[]>
  onComplete: () => void
}

export default function RaceTrack({ horses, animationData, onComplete }: Props) {
  const [checkpoint, setCheckpoint] = useState(0)
  const onCompleteRef = useRef(onComplete)
  useEffect(() => { onCompleteRef.current = onComplete }, [onComplete])

  useEffect(() => {
    let cp = 0

    // Immediately advance to checkpoint 1 to kick off movement
    setCheckpoint(1)
    cp = 1

    const interval = setInterval(() => {
      cp++
      setCheckpoint(cp)
      if (cp >= TOTAL_CHECKPOINTS) {
        clearInterval(interval)
        setTimeout(() => onCompleteRef.current(), CHECKPOINT_INTERVAL)
      }
    }, CHECKPOINT_INTERVAL)

    return () => clearInterval(interval)
  }, [])

  return (
    <div className="relative bg-emerald-900/40 rounded-2xl p-4 overflow-hidden">
      {/* Finish line */}
      <div
        className="absolute top-0 bottom-0 w-px bg-white/25 pointer-events-none"
        style={{ left: "calc(4px + 88%)" }}
      />
      <p
        className="absolute text-white/25 text-xs font-medium pointer-events-none"
        style={{ left: "calc(4px + 89%)", top: "8px" }}
      >
        FINISH
      </p>

      <div className="space-y-2.5 pr-2">
        {horses.map((horse) => {
          const checkpoints = animationData[horse.id] ?? Array(6).fill(0)
          const fraction = checkpoints[Math.min(checkpoint, checkpoints.length - 1)] ?? 0

          return (
            <div key={horse.id} className="relative h-7">
              <div
                className="absolute top-0 flex items-center gap-1.5"
                style={{
                  left: `${fraction * 88}%`,
                  transition: `left ${CHECKPOINT_INTERVAL}ms linear`,
                }}
              >
                <div
                  className="w-5 h-5 rounded-full flex-shrink-0 border border-white/20"
                  style={{ backgroundColor: horse.colour }}
                />
                <span className="text-white text-xs font-medium whitespace-nowrap leading-none">
                  {horse.name}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
