// Pence to pounds for display. Whole pounds show no pence (£20); otherwise two
// decimal places (£10.50). Losses put the sign first: -£20, not £-20.
export function formatMoney(pence: number): string {
  const abs = Math.abs(pence)
  const pounds = (abs / 100).toLocaleString("en-GB", abs % 100 === 0 ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${pence < 0 ? "-" : ""}£${pounds}`
}
