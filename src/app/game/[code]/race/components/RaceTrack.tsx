"use client"

import { useEffect, useRef, useState } from "react"

const CHECKPOINT_INTERVAL = 4000
const TOTAL_CHECKPOINTS = 5

const SPRITE_COLS = 4
const SPRITE_ROWS = 3
const TOTAL_FRAMES = SPRITE_COLS * SPRITE_ROWS
const FRAME_INTERVAL = 80 // ~12fps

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
  const [frame, setFrame] = useState(0)
  const onCompleteRef = useRef(onComplete)
  useEffect(() => { onCompleteRef.current = onComplete }, [onComplete])

  // Track position animation
  useEffect(() => {
    let cp = 0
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

  // Sprite frame animation — all horses share one counter so they gallop in sync
  useEffect(() => {
    const interval = setInterval(() => {
      setFrame((f) => (f + 1) % TOTAL_FRAMES)
    }, FRAME_INTERVAL)
    return () => clearInterval(interval)
  }, [])

  const col = frame % SPRITE_COLS
  const row = Math.floor(frame / SPRITE_COLS)
  const xPercent = (col / (SPRITE_COLS - 1)) * 100
  const yPercent = (row / (SPRITE_ROWS - 1)) * 100
  const maskPosition = `${xPercent}% ${yPercent}%`

  return (
    <div className="relative bg-emerald-900/40 rounded-2xl px-4 pt-8 pb-4 overflow-hidden">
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

      <div className="space-y-1 pr-2">
        {horses.map((horse) => {
          const checkpoints = animationData[horse.id] ?? Array(6).fill(0)
          const fraction = checkpoints[Math.min(checkpoint, checkpoints.length - 1)] ?? 0

          return (
            <div key={horse.id} className="relative h-14">
              <div
                className="absolute top-0 flex items-end gap-1.5"
                style={{
                  left: `${fraction * 88}%`,
                  transition: `left ${CHECKPOINT_INTERVAL}ms linear`,
                }}
              >
                {/* Horse sprite masked with per-horse colour */}
                <span className="text-white text-xs font-medium whitespace-nowrap leading-none mb-1">
                  {horse.name}
                </span>
                <div
                  className="flex-shrink-0"
                  style={{
                    width: 64,
                    height: 48,
                    backgroundColor: horse.colour,
                    WebkitMaskImage: "url('/images/horse-sprite-sheet.png')",
                    maskImage: "url('/images/horse-sprite-sheet.png')",
                    WebkitMaskSize: `${SPRITE_COLS * 100}% ${SPRITE_ROWS * 100}%`,
                    maskSize: `${SPRITE_COLS * 100}% ${SPRITE_ROWS * 100}%`,
                    WebkitMaskPosition: maskPosition,
                    maskPosition,
                    WebkitMaskRepeat: "no-repeat",
                    maskRepeat: "no-repeat",
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
