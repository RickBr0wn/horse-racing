import { spokenOdds } from "@/lib/format"

// Odds as everyone sees them ("8/1"), and as a screen reader says them ("8 to 1").
// data-odds lets tests read the value without the spoken copy.
export default function Odds({ value, className }: { value: string; className?: string }) {
  return (
    <span className={className} data-odds={value}>
      <span aria-hidden>{value}</span>
      <span className="sr-only">{spokenOdds(value)}</span>
    </span>
  )
}
