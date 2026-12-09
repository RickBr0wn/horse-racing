"use client"

import { useEffect, useRef } from "react"

// What every dialog in the game needs for keyboards and screen readers: focus
// moves to its Close button when it opens, Escape closes it, and focus goes
// back to whatever opened it when it closes.
// onClose is read through a ref: callers pass a new arrow every render, and
// re-running the effect would yank focus back to Close each time.
export function useDialog(onClose: () => void) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current()
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      opener?.focus?.()
    }
  }, [])
  return closeRef
}
