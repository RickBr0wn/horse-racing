// Pence to pounds for display. Whole pounds show no pence (£20); otherwise two
// decimal places (£10.50). Losses put the sign first: -£20, not £-20.
export function formatMoney(pence: number): string {
  const abs = Math.abs(pence)
  const pounds = (abs / 100).toLocaleString("en-GB", abs % 100 === 0 ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${pence < 0 ? "-" : ""}£${pounds}`
}

// Fractional odds as a screen reader should say them. "8/1" alone can come out
// as "eight slash one", or even a date; "1/1" is what a bookie calls evens.
export function spokenOdds(odds: string): string {
  const m = odds.match(/^(\d+)\/(\d+)$/)
  if (!m) return odds
  return m[1] === m[2] ? "evens" : `${m[1]} to ${m[2]}`
}
