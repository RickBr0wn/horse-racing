"use client"

import { useEffect, useState } from "react"

const RACE_DURATION = 20000

type CommentaryLine = { time: number; text: string }

type Props = { commentary: CommentaryLine[] }

export default function CommentaryFeed({ commentary }: Props) {
  const [lines, setLines] = useState<string[]>([])

  useEffect(() => {
    const timers = commentary.map(({ time, text }) =>
      setTimeout(() => {
        setLines((prev) => [text, ...prev])
      }, time * RACE_DURATION)
    )
    return () => timers.forEach(clearTimeout)
  }, [])

  return (
    <div className="bg-white/5 rounded-xl px-4 py-3 h-28 overflow-hidden">
      {lines.length === 0 ? (
        <p className="text-emerald-500 text-sm italic">And they're off...</p>
      ) : (
        <div className="space-y-1">
          {lines.map((line, i) => (
            <p
              key={i}
              className={`text-sm leading-snug ${
                i === 0 ? "text-white font-medium" : "text-white/35"
              }`}
            >
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
