// PROTOTYPE: three ways to browse the horses before betting (milestone 6).
// Question: on a phone, which way of reading the cards is quickest and most fun?
// Variants via ?variant=A|B|C. Real engine data with fixed seeds; nothing is saved.
import { notFound } from "next/navigation"
import { createRng } from "@/lib/race/rng"
import { HORSE_NAMES } from "@/lib/race/names"
import { makeStableStats } from "@/lib/race/stable"
import { simulateStableRace, stableHistory } from "@/lib/race/simulate"
import { toPublicHorse } from "@/lib/race/settlement"
import CardDeckPrototype from "./CardDeckPrototype"

export default async function Page({ searchParams }: { searchParams: Promise<{ variant?: string }> }) {
  if (process.env.VERCEL_ENV === "production") notFound()
  const { variant = "A" } = await searchParams

  const rand = createRng(2026)
  const names = [...HORSE_NAMES].sort(() => rand() - 0.5).slice(0, 16)
  const stable = makeStableStats(rand, names).map((h, i) => ({ id: `s${i}`, ...h }))
  const done: { status: string; horses: unknown }[] = []
  for (let r = 0; r < 2; r++) done.push({ status: "COMPLETE", horses: simulateStableRace(stable, stableHistory(done), 100 + r) })
  const race = simulateStableRace(stable, stableHistory(done), 102)

  // Runner ids are random per Race; fix them so each horse keeps its look between reloads
  return <CardDeckPrototype variant={variant} horses={race.horses.map((h, i) => ({ ...toPublicHorse(h), id: `runner-${i}` }))} conditions={race.conditions!} />
}
