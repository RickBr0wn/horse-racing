// A horse's card, opened from the betting list (milestone 6, variant B of the
// card deck prototype in #11). Tap the card to flip it: the front is who the
// horse is, the back is how today suits them. Rendered inside BettingPanel,
// a client component, so it runs on the client without its own directive.
/* eslint-disable @next/next/no-img-element -- pre-sized WebP from `pnpm art` */
import { useEffect, useId, useRef, useState } from "react"
import { artFor, castMember } from "@/lib/race/cast"
import { STYLE_ICON, conditionsLine, describeHorse, tipFor, type Fit } from "@/lib/race/card"
import type { PublicHorse } from "@/lib/race/settlement"
import type { Conditions } from "@/lib/race/stable"
import { useReducedMotion } from "@/lib/hooks/useReducedMotion"
import Odds from "./Odds"
import { useDialog } from "@/lib/hooks/useDialog"

const FIT_TEXT: Record<Fit, string> = { suits: "text-emerald-700", neutral: "text-stone-600", against: "text-rose-700" }
const FIT_WORD: Record<Fit, string> = { suits: "suits today", neutral: "", against: "not today" }

type Props = {
  horse: PublicHorse
  number: number
  conditions: Conditions | null | undefined
  onBack: () => void
  onClose: () => void
}

export default function HorseCardSheet({ horse, number, conditions, onBack, onClose }: Props) {
  const [flipped, setFlipped] = useState(false)
  const still = useReducedMotion()
  const titleId = useId()
  const { dialogRef, closeRef } = useDialog(onClose)

  // Flipping makes the face that held focus inert, which would drop focus to
  // the page. Hand it to the same button on the face now showing.
  const frontFlipRef = useRef<HTMLButtonElement>(null)
  const backFlipRef = useRef<HTMLButtonElement>(null)
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    const flipButton = flipped ? backFlipRef.current : frontFlipRef.current
    // Browsers differ: focus may drop to <body> or stay stuck on the inert button
    const active = document.activeElement
    if (!active || active === document.body || active.closest("[inert]")) flipButton?.focus()
  }, [flipped])

  const card = describeHorse(horse, conditions)
  const art = artFor(horse.name)
  const joke = castMember(horse.name)?.joke
  const face = "absolute inset-0 rounded-3xl bg-stone-50 text-stone-900 shadow-2xl p-5 flex flex-col"
  const hidden = { backfaceVisibility: "hidden" as const, WebkitBackfaceVisibility: "hidden" as const }

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center bg-black/60" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md mx-auto p-4 pb-6 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Tapping anywhere on the card flips it; the button at the bottom of
            each face is the same action for keyboards and screen readers, so
            the card's own words stay readable rather than hidden in a label. */}
        <div
          className="relative block w-full h-[min(540px,calc(100dvh-7rem))] text-left cursor-pointer"
          style={{ perspective: 1200 }}
          onClick={() => setFlipped((f) => !f)}
        >
          <span
            className={`relative block w-full h-full ${still ? "" : "transition-transform duration-500"}`}
            style={{ transformStyle: "preserve-3d", transform: flipped ? "rotateY(180deg)" : "none" }}
          >
            {/* Front: who the horse is */}
            <span className={face} style={hidden} inert={flipped}>
              <span className="flex items-start justify-between">
                <span className="text-sm font-bold tracking-widest text-stone-600">No. {number}</span>
                <span className="rounded-full bg-amber-400 px-4 py-1 text-2xl font-black tabular-nums">
                  <span className="sr-only">Odds </span>
                  <Odds value={horse.odds} />
                </span>
              </span>
              <span className="flex-1 min-h-0 flex items-center justify-center my-2">
                {/* As big as the card's spare height allows, up to 240px */}
                <span className="block h-full max-h-60 aspect-square rounded-full p-1.5" style={{ background: horse.colour }}>
                  {art ? (
                    <img src={art.portrait} alt="" width={240} height={240} className="block w-full h-full rounded-full bg-emerald-900 object-cover" />
                  ) : (
                    <span className="grid place-items-center w-full h-full rounded-full bg-emerald-900 text-white text-7xl font-black">
                      {horse.name.charAt(0)}
                    </span>
                  )}
                </span>
              </span>
              <span id={titleId} className="block text-4xl font-black leading-tight">{horse.name}</span>
              {card && (
                <span className="block mt-2 text-xl font-semibold">
                  <span aria-hidden>{STYLE_ICON[horse.runningStyle!]}</span> {card.style} ·{" "}
                  {card.form === "First run" ? "First run" : <>Form <span className="tabular-nums">{card.form}</span></>}
                </span>
              )}
              {joke && <span className="block mt-3 text-xl leading-snug italic text-stone-700">&ldquo;{joke}&rdquo;</span>}
              {/* The words you see are the button's name, so voice control can say them */}
              <button ref={frontFlipRef} type="button" className="block mx-auto mt-auto min-h-11 px-4 text-center text-base text-stone-600 underline underline-offset-4">
                See {horse.name}&apos;s stats
              </button>
            </span>

            {/* Back: the stats against today */}
            <span className={face} style={{ ...hidden, transform: "rotateY(180deg)" }} inert={!flipped}>
              <span className="block text-3xl font-black leading-tight">{horse.name}</span>
              {conditions && <span className="block mt-1 text-lg text-stone-600">Today: {conditionsLine(conditions)}</span>}
              {card ? (
                <>
                  <span className="mt-4 grid gap-3">
                    <Stat label="Running style" value={<><span aria-hidden>{STYLE_ICON[horse.runningStyle!]}</span> {card.style}</>} />
                    <Stat label="Stamina" value={card.stamina} fit={card.distanceFit} />
                    <Stat label="Ground" value={card.likes} fit={card.goingFit} />
                    <Stat label="Form tonight" value={<span className="tabular-nums">{card.form}</span>} />
                  </span>
                  <span className="block mt-auto rounded-2xl bg-amber-100 p-3 text-lg leading-snug">
                    <span className="font-bold">Tipster says: </span>
                    {tipFor(card.goingFit, card.distanceFit)}
                  </span>
                </>
              ) : (
                <span className="block mt-4 text-lg text-stone-600">No stats for this one.</span>
              )}
              <button ref={backFlipRef} type="button" className="block mx-auto mt-3 min-h-11 px-4 text-center text-base text-stone-600 underline underline-offset-4">
                Flip back to {horse.name}
              </button>
            </span>
          </span>
        </div>

        <div className="flex gap-2">
          <button ref={closeRef} type="button" onClick={onClose} className="rounded-xl bg-white/15 px-5 py-3 min-h-12 text-lg text-white">
            Close
          </button>
          <button type="button" onClick={onBack} className="flex-1 rounded-xl bg-amber-400 py-3 min-h-12 text-lg font-bold text-stone-900">
            Back {horse.name} at <Odds value={horse.odds} />
          </button>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, fit }: { label: string; value: React.ReactNode; fit?: Fit }) {
  return (
    <span className="block">
      <span className="block text-stone-600 text-sm uppercase tracking-widest">{label}</span>
      <span className={`block text-2xl font-bold leading-tight ${fit ? FIT_TEXT[fit] : ""}`}>
        {value}
        {fit && FIT_WORD[fit] && <span className="ml-2 text-base font-medium">({FIT_WORD[fit]})</span>}
      </span>
    </span>
  )
}
