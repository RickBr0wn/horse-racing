export function formatMoney(pence: number): string {
  return `£${(pence / 100).toLocaleString("en-GB")}`
}
