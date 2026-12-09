// Server only: which Pusher channel a pairing code lives on. The name is a
// keyed fingerprint (an HMAC) of the code, so knowing a code doesn't tell an
// outsider where to listen, and they can't listen in on a Host pairing their
// TV. Only the server, holding AUTH_SECRET, can turn a code into its channel.
import { createHmac } from "node:crypto"

export function pairChannelFor(code: string): string {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error("AUTH_SECRET is not set")
  const digest = createHmac("sha256", secret).update(`tv-pair:${code}`).digest("hex").slice(0, 32)
  return `tv-pair-${digest}`
}
