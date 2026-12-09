"use client"
// PROTOTYPE ONLY. Floating bar to flip between ?variant= options.
import { useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"

export default function PrototypeSwitcher({ variants, current }: { variants: { key: string; name: string }[]; current: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const index = Math.max(0, variants.findIndex((v) => v.key === current))
  const go = (step: number) => {
    const next = variants[(index + step + variants.length) % variants.length]
    router.replace(`${pathname}?variant=${next.key}`, { scroll: false })
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement
      if (t.closest("input, textarea, [contenteditable]")) return
      if (e.key === "ArrowLeft") go(-1)
      if (e.key === "ArrowRight") go(1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 rounded-full bg-fuchsia-600 text-white shadow-2xl ring-2 ring-white/70 px-1 py-1 text-sm font-semibold">
      <button onClick={() => go(-1)} className="w-9 h-9 rounded-full hover:bg-white/20" aria-label="Previous variant">←</button>
      <span className="px-2 whitespace-nowrap">{variants[index].key}: {variants[index].name}</span>
      <button onClick={() => go(1)} className="w-9 h-9 rounded-full hover:bg-white/20" aria-label="Next variant">→</button>
    </div>
  )
}
