"use client"
// PROTOTYPE ONLY. Three ways to browse the cards; the winner gets rebuilt properly.
import { useState, type ReactNode } from "react"
import CartoonHorse from "../../game/[code]/race/components/CartoonHorse"
import PrototypeSwitcher from "../PrototypeSwitcher"
import { lookFor } from "@/lib/race/look"
import { conditionsLine, describeHorse, type Fit } from "@/lib/race/card"
import type { PublicHorse } from "@/lib/race/settlement"
import type { Conditions } from "@/lib/race/stable"

type Props = { variant: string; horses: PublicHorse[]; conditions: Conditions }

const VARIANTS = [
  { key: "A", name: "Swipe deck" },
  { key: "B", name: "List + card" },
  { key: "C", name: "Carousel" },
]

const STYLE_ICON: Record<string, string> = { "front-runner": "⚡", stalker: "🎯", closer: "🌪️" }
const FIT_TEXT: Record<Fit, string> = { suits: "text-emerald-600", neutral: "text-stone-500", against: "text-rose-600" }
const QUIPS = [
  "Once won a race by sneezing over the line.",
  "Eats a mince pie before every start. Refuses to explain.",
  "Thinks the photographers are here for him.",
  "Has never once looked at the other horses.",
  "Runs faster when someone shouts his name. Try it.",
  "Owner's nan named her. Owner's nan is always right.",
  "Allergic to second place.",
  "Got lost in the car park last week. Still finished fourth.",
  "Trains on Christmas pudding and pure spite.",
  "Fancies the grey in lane three. Distracted easily.",
  "Has a lucky horseshoe. Wears it. Obviously.",
  "Was a carriage horse. Wants a better life.",
  "Doesn't like rain, wind, crowds or losing.",
  "The bookies keep getting her wrong. She knows.",
  "Sleeps standing up. Races lying down, apparently.",
  "Quietly confident. Loudly hungry.",
]
const quipFor = (name: string) => QUIPS[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % QUIPS.length]

function tipFor(going: Fit, distance: Fit) {
  if (going === "suits" && distance === "suits") return "Ground and trip both suit. One to watch."
  if (going === "suits") return "Loves today's ground."
  if (distance === "suits") return "Today's trip is right up their street."
  if (going === "against" && distance === "against") return "Up against it today. Needs a miracle."
  if (going === "against") return "Won't enjoy this ground."
  if (distance === "against") return "Wrong trip for this one."
  return "Nothing for or against. Form is your guide."
}

function Portrait({ horse, index, size }: { horse: PublicHorse; index: number; size: number }) {
  return (
    <div className="flex items-center justify-center rounded-2xl" style={{ background: `${horse.colour}33` }}>
      <CartoonHorse c={lookFor(horse, index + 1)} stride={0} expression="normal" size={size} headOnly />
    </div>
  )
}

// The card itself: tap to flip between the front (who) and back (the numbers)
function HorseCard({ horse, index, conditions, footer }: { horse: PublicHorse; index: number; conditions: Conditions; footer?: ReactNode }) {
  const [flipped, setFlipped] = useState(false)
  const card = describeHorse(horse, conditions)!
  const face = "absolute inset-0 rounded-3xl bg-stone-50 text-stone-900 shadow-2xl p-5 flex flex-col"
  return (
    <div className="relative w-full h-full" style={{ perspective: 1200 }}>
      <div
        className="relative w-full h-full transition-transform duration-500"
        style={{ transformStyle: "preserve-3d", transform: flipped ? "rotateY(180deg)" : "none" }}
        onClick={() => setFlipped((f) => !f)}
      >
        <div className={face} style={{ backfaceVisibility: "hidden" }}>
          <div className="flex items-start justify-between">
            <span className="text-xs font-bold tracking-widest text-stone-400">No. {index + 1}</span>
            <span className="rounded-full bg-amber-400 px-3 py-1 text-lg font-black tabular-nums">{horse.odds}</span>
          </div>
          <div className="flex-1 min-h-0 flex items-center justify-center my-2">
            <Portrait horse={horse} index={index} size={150} />
          </div>
          <h2 className="text-2xl font-black leading-tight">{horse.name}</h2>
          <p className="mt-1 text-sm font-semibold">
            {STYLE_ICON[horse.runningStyle ?? ""]} {card.style} · Form <span className="tabular-nums">{card.form}</span>
          </p>
          <p className="mt-2 text-sm italic text-stone-600">&ldquo;{quipFor(horse.name)}&rdquo;</p>
          <p className="mt-3 text-center text-xs text-stone-400">Tap to flip</p>
          {footer}
        </div>
        <div className={face} style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
          <h2 className="text-xl font-black">{horse.name}</h2>
          <p className="text-xs text-stone-500">Today: {conditionsLine(conditions)}</p>
          <dl className="mt-4 space-y-3 text-sm">
            <div><dt className="text-stone-400 text-xs uppercase tracking-wide">Running style</dt><dd className="font-semibold">{STYLE_ICON[horse.runningStyle ?? ""]} {card.style}</dd></div>
            <div><dt className="text-stone-400 text-xs uppercase tracking-wide">Stamina</dt><dd className={`font-semibold ${FIT_TEXT[card.distanceFit]}`}>{card.stamina}</dd></div>
            <div><dt className="text-stone-400 text-xs uppercase tracking-wide">Ground</dt><dd className={`font-semibold ${FIT_TEXT[card.goingFit]}`}>{card.likes}</dd></div>
            <div><dt className="text-stone-400 text-xs uppercase tracking-wide">Form tonight</dt><dd className="font-semibold tabular-nums">{card.form}</dd></div>
          </dl>
          <div className="mt-auto rounded-2xl bg-amber-100 p-3 text-sm">
            <span className="font-bold">Tipster says: </span>{tipFor(card.goingFit, card.distanceFit)}
          </div>
          <p className="mt-3 text-center text-xs text-stone-400">Tap to flip back</p>
          {footer}
        </div>
      </div>
    </div>
  )
}

// Stand-in for the real stake box. Nothing is sent anywhere.
function MockBet({ horse, onBack }: { horse: PublicHorse; onBack?: () => void }) {
  const [stake, setStake] = useState("10")
  const [placed, setPlaced] = useState(false)
  if (placed) {
    return (
      <div className="rounded-2xl bg-emerald-800 p-4 text-center text-white">
        <p className="font-bold">£{stake} each-way on {horse.name} at {horse.odds}</p>
        <p className="text-xs text-emerald-200 mt-1">(Prototype: nothing was saved)</p>
        <button onClick={() => setPlaced(false)} className="mt-2 text-sm underline">Change</button>
      </div>
    )
  }
  return (
    <div className="rounded-2xl bg-white/10 p-4 space-y-3 text-white">
      <p className="text-sm">Backing <span className="font-bold">{horse.name}</span> at <span className="text-amber-400 font-bold">{horse.odds}</span></p>
      <div className="flex gap-2">
        {["10", "20", "50", "100"].map((s) => (
          <button key={s} onClick={() => setStake(s)} className={`flex-1 rounded-xl py-2 font-bold ${stake === s ? "bg-amber-400 text-stone-900" : "bg-white/10"}`}>£{s}</button>
        ))}
      </div>
      <div className="flex gap-2">
        {onBack && <button onClick={onBack} className="rounded-xl bg-white/10 px-4 py-3">Back</button>}
        <button onClick={() => setPlaced(true)} className="flex-1 rounded-xl bg-amber-400 py-3 font-bold text-stone-900">Place £{stake} each-way</button>
      </div>
    </div>
  )
}

function ConditionsBanner({ conditions }: { conditions: Conditions }) {
  return <p className="text-center text-sm text-emerald-200">Race 3 · <span className="font-semibold text-white">{conditionsLine(conditions)}</span></p>
}

// A: Tinder-style. Swipe right to shortlist, left to skip, then pick from the shortlist.
function VariantA({ horses, conditions }: Omit<Props, "variant">) {
  const [pos, setPos] = useState(0)
  const [shortlist, setShortlist] = useState<number[]>([])
  const [drag, setDrag] = useState<{ startX: number; dx: number } | null>(null)
  const [chosen, setChosen] = useState<number | null>(null)
  const [skipToList, setSkipToList] = useState(false)

  const decide = (keep: boolean) => {
    if (keep) setShortlist((s) => [...s, pos])
    setPos((p) => p + 1)
    setDrag(null)
  }
  const finished = pos >= horses.length || skipToList

  if (chosen !== null) return <div className="space-y-4"><ConditionsBanner conditions={conditions} /><MockBet horse={horses[chosen]} onBack={() => setChosen(null)} /></div>

  if (finished) {
    const list = skipToList || shortlist.length === 0 ? horses.map((_, i) => i) : shortlist
    return (
      <div className="space-y-3">
        <ConditionsBanner conditions={conditions} />
        <h2 className="text-white text-xl font-bold">{skipToList || shortlist.length === 0 ? "All runners" : `Your shortlist (${list.length})`}</h2>
        {list.map((i) => {
          const h = horses[i]
          const card = describeHorse(h, conditions)!
          return (
            <button key={h.id} onClick={() => setChosen(i)} className="w-full flex items-center gap-3 rounded-2xl bg-white/10 p-3 text-left text-white">
              <div className="w-14 shrink-0"><Portrait horse={h} index={i} size={56} /></div>
              <div className="flex-1 min-w-0">
                <p className="font-bold">{h.name}</p>
                <p className="text-xs text-white/60">{STYLE_ICON[h.runningStyle ?? ""]} {card.style} · {card.likes} · {card.form === "First run" ? card.form : `Form ${card.form}`}</p>
              </div>
              <span className="text-amber-400 font-black">{h.odds}</span>
            </button>
          )
        })}
        <button onClick={() => { setPos(0); setShortlist([]); setSkipToList(false) }} className="w-full py-2 text-sm text-emerald-200 underline">Go through the deck again</button>
      </div>
    )
  }

  const dx = drag?.dx ?? 0
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm text-emerald-200">
        <ConditionsBanner conditions={conditions} />
        <button onClick={() => setSkipToList(true)} className="underline">Skip to list</button>
      </div>
      <p className="text-center text-xs text-white/50">{pos + 1} of {horses.length} · {shortlist.length} shortlisted</p>
      <div className="relative h-[460px] select-none touch-pan-y">
        {pos + 1 < horses.length && (
          <div className="absolute inset-0 scale-95 translate-y-3 opacity-60 pointer-events-none">
            <HorseCard key={horses[pos + 1].id} horse={horses[pos + 1]} index={pos + 1} conditions={conditions} />
          </div>
        )}
        <div
          className="absolute inset-0"
          style={{ transform: `translateX(${dx}px) rotate(${dx / 18}deg)`, transition: drag ? "none" : "transform 0.2s" }}
          onPointerDown={(e) => setDrag({ startX: e.clientX, dx: 0 })}
          onPointerMove={(e) => drag && setDrag({ ...drag, dx: e.clientX - drag.startX })}
          onPointerUp={() => (Math.abs(dx) > 90 ? decide(dx > 0) : setDrag(null))}
          onPointerCancel={() => setDrag(null)}
        >
          <HorseCard key={horses[pos].id} horse={horses[pos]} index={pos} conditions={conditions} />
          {Math.abs(dx) > 30 && (
            <span className={`absolute top-6 ${dx > 0 ? "left-6 border-emerald-500 text-emerald-500" : "right-6 border-rose-500 text-rose-500"} rotate-[-12deg] rounded-lg border-4 px-3 py-1 text-2xl font-black bg-white/80`}>
              {dx > 0 ? "SHORTLIST" : "NOPE"}
            </span>
          )}
        </div>
      </div>
      <div className="flex justify-center gap-6">
        <button onClick={() => decide(false)} className="w-16 h-16 rounded-full bg-white/10 text-2xl text-rose-300">✕</button>
        <button onClick={() => decide(true)} className="w-16 h-16 rounded-full bg-white/10 text-2xl text-emerald-300">♥</button>
      </div>
    </div>
  )
}

// B: Plain list, quickest to scan. Tap a horse to open its card in a sheet.
function VariantB({ horses, conditions }: Omit<Props, "variant">) {
  const [open, setOpen] = useState<number | null>(null)
  const [betting, setBetting] = useState<number | null>(null)
  if (betting !== null) return <div className="space-y-4"><ConditionsBanner conditions={conditions} /><MockBet horse={horses[betting]} onBack={() => setBetting(null)} /></div>
  return (
    <div className="space-y-2">
      <ConditionsBanner conditions={conditions} />
      {horses.map((h, i) => {
        const card = describeHorse(h, conditions)!
        return (
          <button key={h.id} onClick={() => setOpen(i)} className="w-full flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2 pr-3 text-left">
            <span className="w-6 text-center text-white/40 text-sm">{i + 1}</span>
            <span className="w-11 shrink-0"><Portrait horse={h} index={i} size={44} /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-white font-semibold truncate">{h.name}</span>
              <span className="block text-xs text-white/50">{STYLE_ICON[h.runningStyle ?? ""]} {card.form === "First run" ? "First run" : `Form ${card.form}`}</span>
            </span>
            <span className="text-amber-400 font-black tabular-nums">{h.odds}</span>
            <span className="text-white/30">›</span>
          </button>
        )
      })}
      {open !== null && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/60" onClick={() => setOpen(null)}>
          <div className="w-full max-w-md mx-auto p-4 pb-20 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="h-[440px]"><HorseCard key={horses[open].id} horse={horses[open]} index={open} conditions={conditions} /></div>
            <div className="flex gap-2">
              <button onClick={() => setOpen(null)} className="rounded-xl bg-white/15 px-4 py-3 text-white">Close</button>
              <button onClick={() => { setBetting(open); setOpen(null) }} className="flex-1 rounded-xl bg-amber-400 py-3 font-bold text-stone-900">Back {horses[open].name}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// C: Sideways carousel, every card full size, odds strip always visible to jump around.
function VariantC({ horses, conditions }: Omit<Props, "variant">) {
  const [betting, setBetting] = useState<number | null>(null)
  if (betting !== null) return <div className="space-y-4"><ConditionsBanner conditions={conditions} /><MockBet horse={horses[betting]} onBack={() => setBetting(null)} /></div>
  return (
    <div className="space-y-3">
      <ConditionsBanner conditions={conditions} />
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-4 px-4">
        {horses.map((h, i) => (
          <a key={h.id} href={`#card-${i}`} className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-xs text-white">
            <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: h.colour }} />
            {h.name.split(" ")[0]} <span className="text-amber-400 font-bold">{h.odds}</span>
          </a>
        ))}
      </div>
      <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory -mx-4 px-8 pb-2">
        {horses.map((h, i) => (
          <div key={h.id} id={`card-${i}`} className="snap-center shrink-0 w-[85%] h-[470px]">
            <HorseCard
              horse={h}
              index={i}
              conditions={conditions}
              footer={
                <button
                  onClick={(e) => { e.stopPropagation(); setBetting(i) }}
                  className="mt-2 w-full rounded-xl bg-amber-400 py-2.5 font-bold text-stone-900"
                >
                  Back at {h.odds}
                </button>
              }
            />
          </div>
        ))}
      </div>
      <p className="text-center text-xs text-white/40">Swipe sideways for the next horse</p>
    </div>
  )
}

export default function CardDeckPrototype({ variant, horses, conditions }: Props) {
  const current = VARIANTS.some((v) => v.key === variant) ? variant : "A"
  return (
    <main className="min-h-screen bg-emerald-950 px-4 pt-6 pb-24">
      <div className="max-w-md mx-auto">
        <p className="mb-3 text-center text-[10px] font-bold tracking-[0.2em] text-fuchsia-300">PROTOTYPE · CARD DECK</p>
        {current === "A" && <VariantA horses={horses} conditions={conditions} />}
        {current === "B" && <VariantB horses={horses} conditions={conditions} />}
        {current === "C" && <VariantC horses={horses} conditions={conditions} />}
      </div>
      <PrototypeSwitcher variants={VARIANTS} current={current} />
    </main>
  )
}
