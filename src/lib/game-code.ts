// No ambiguous characters (0/O, 1/I/L)
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

export function generateCode(): string {
  return Array.from(
    { length: 6 },
    () => CHARS[Math.floor(Math.random() * CHARS.length)]
  ).join("")
}
