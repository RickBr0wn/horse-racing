// Pairing a TV with a Game, the way you'd sign a TV in to a streaming app:
// the TV shows a short code, the Host types it on their phone, and the TV
// jumps into the Game. The TV never signs in, holds money or bets.

// No letters that are easy to confuse across a room (I/L, O/Q, B, G, S, Z)
export const PAIR_ALPHABET = "ACDEFHJKMNPRTUVWXY"
export const PAIR_LENGTH = 4

export function newPairCode(rand: () => number = Math.random): string {
  let code = ""
  for (let i = 0; i < PAIR_LENGTH; i++) code += PAIR_ALPHABET[Math.floor(rand() * PAIR_ALPHABET.length)]
  return code
}

// What the Host typed, tidied up; null if it can't be a pairing code
export function normalisePairCode(input: string): string | null {
  const code = input.replace(/[\s-]/g, "").toUpperCase()
  if (code.length !== PAIR_LENGTH) return null
  return [...code].every((c) => PAIR_ALPHABET.includes(c)) ? code : null
}

// The channel a code lives on is worked out on the server: see tv-pairing-server.ts
