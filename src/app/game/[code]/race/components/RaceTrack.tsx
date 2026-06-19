"use client"

import { useEffect, useState } from "react"

const CHECKPOINT_INTERVAL = 4000
const TOTAL_CHECKPOINTS = 5

const SPRITE_COLS = 4
const SPRITE_ROWS = 3
const TOTAL_FRAMES = SPRITE_COLS * SPRITE_ROWS
const FRAME_INTERVAL = 80 // ~12fps

const MASK_POSITIONS = Array.from({ length: TOTAL_FRAMES }, (_, f) => {
  const col = f % SPRITE_COLS
  const row = Math.floor(f / SPRITE_COLS)
  return `${(col / (SPRITE_COLS - 1)) * 100}% ${(row / (SPRITE_ROWS - 1)) * 100}%`
})

// Shared frame clock — one interval drives all mounted HorseSprite components in sync
let sharedFrame = 0
const frameSubscribers = new Set<() => void>()
let frameInterval: ReturnType<typeof setInterval> | null = null

function subscribeToFrame(cb: () => void): () => void {
  frameSubscribers.add(cb)
  if (!frameInterval) {
    frameInterval = setInterval(() => {
      sharedFrame = (sharedFrame + 1) % TOTAL_FRAMES
      frameSubscribers.forEach((fn) => fn())
    }, FRAME_INTERVAL)
  }
  return () => {
    frameSubscribers.delete(cb)
    if (frameSubscribers.size === 0 && frameInterval) {
      clearInterval(frameInterval)
      frameInterval = null
      sharedFrame = 0
    }
  }
}

function HorseSprite({ colour }: { colour: string }) {
  const [frame, setFrame] = useState(sharedFrame)

  useEffect(() => {
    return subscribeToFrame(() => setFrame(sharedFrame))
  }, [])

  return (
    <div
      className="flex-shrink-0"
      style={{
        width: 64,
        height: 48,
        backgroundColor: colour,
        maskImage: "url('/images/horse-sprite-sheet.png')",
        maskSize: `${SPRITE_COLS * 100}% ${SPRITE_ROWS * 100}%`,
        maskPosition: MASK_POSITIONS[frame],
        maskRepeat: "no-repeat",
      }}
    />
  )
}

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

  useEffect(() => {
    let cp = 0
    setCheckpoint(1)
    cp = 1

    const interval = setInterval(() => {
      cp++
      setCheckpoint(cp)
      if (cp >= TOTAL_CHECKPOINTS) {
        clearInterval(interval)
        setTimeout(() => onComplete(), CHECKPOINT_INTERVAL)
      }
    }, CHECKPOINT_INTERVAL)

    return () => clearInterval(interval)
  }, [onComplete])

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
                <span className="text-white text-xs font-medium whitespace-nowrap leading-none mb-1">
                  {horse.name}
                </span>
                <HorseSprite colour={horse.colour} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
