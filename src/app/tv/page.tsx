// Where a TV starts. No sign-in: it shows a code, the Host types it on their
// phone, and this screen jumps into their Game's TV view.
import { connection } from "next/server"
import GallopStrip from "@/app/components/GallopStrip"
import { newPairCode } from "@/lib/tv-pairing"
import { pairChannelFor } from "@/lib/tv-pairing-server"
import PairingCode from "./PairingCode"

export const metadata = { title: "Race Night on the TV" }

export default async function TvStartPage() {
  // Every TV needs its own code, so this page is made fresh for each visit
  await connection()
  const code = newPairCode()
  return (
    <main className="min-h-screen bg-emerald-950 text-white flex flex-col">
      <GallopStrip height="h-[30vh] min-h-48" />
      <div className="flex-1 flex flex-col items-center justify-center text-center px-[4vw] py-[4vh] gap-[2.5vh]">
        <h1 className="font-display text-amber-300 text-[clamp(2.5rem,6vw,7rem)] leading-none drop-shadow-[0_3px_0_rgba(0,0,0,0.35)]">
          Race Night
        </h1>
        <PairingCode code={code} channelName={pairChannelFor(code)} />
      </div>
    </main>
  )
}
