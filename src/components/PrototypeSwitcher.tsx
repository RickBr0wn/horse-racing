"use client"

// PROTOTYPE tooling: floating bar to flip between ?variant= options. Dev only.
import { useCallback, useEffect } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

type Props = { variants: { key: string; label: string }[]; current: string }

export default function PrototypeSwitcher({ variants, current }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const index = Math.max(0, variants.findIndex((v) => v.key === current))

  const go = useCallback((delta: number) => {
    const next = variants[(index + delta + variants.length) % variants.length]
    const params = new URLSearchParams(searchParams.toString())
    params.set("variant", next.key)
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }, [index, variants, pathname, router, searchParams])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement
      if (el.closest("input, textarea, select, [contenteditable]")) return
      if (e.key === "ArrowLeft") go(-1)
      if (e.key === "ArrowRight") go(1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [go])

  if (process.env.NODE_ENV === "production") return null

  const v = variants[index]
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-black text-white rounded-full px-3 py-2 shadow-2xl ring-2 ring-fuchsia-500 font-mono text-sm">
      <button onClick={() => go(-1)} className="px-2 hover:text-fuchsia-400" aria-label="Previous variant">←</button>
      <span>{v.key} ({v.label})</span>
      <button onClick={() => go(1)} className="px-2 hover:text-fuchsia-400" aria-label="Next variant">→</button>
    </div>
  )
}
