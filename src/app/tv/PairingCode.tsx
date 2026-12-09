"use client"

// Shows this TV's pairing code and waits for the Host to type it in. The
// server makes the code and its secret channel name for each visit, so every
// TV gets its own.
import { useEffect, useState } from "react"
import { getPusherClient } from "@/lib/pusher-client"

const FRESH_FOR_MS = 15 * 60 * 1000 // a new code now and then, so an old one can't be reused

export default function PairingCode({ code, channelName }: { code: string; channelName: string }) {
  const [joining, setJoining] = useState(false)

  // A fresh code means a fresh visit: the server makes both halves
  useEffect(() => {
    const timer = setTimeout(() => window.location.reload(), FRESH_FOR_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const pusher = getPusherClient()
    const channel = pusher.subscribe(channelName)
    channel.bind("paired", (d: { gameCode: string }) => {
      if (!/^[A-Z0-9]{6}$/.test(d.gameCode)) return
      setJoining(true)
      window.location.assign(`/game/${d.gameCode}/tv`)
    })
    return () => {
      channel.unbind_all()
      pusher.unsubscribe(channelName)
    }
  }, [channelName])

  if (joining) {
    return <p className="text-[clamp(1.5rem,3vw,3.5rem)] font-bold" role="status">Connected. Off to the races…</p>
  }

  return (
    <>
      <p className="text-emerald-100 text-[clamp(1.2rem,2.2vw,2.8rem)] max-w-[40ch]">
        On the Host&apos;s phone, open your Game and tap <b className="text-white">Connect a TV</b>, then type:
      </p>
      <p
        data-testid="tv-code"
        className="font-mono font-black text-amber-300 tracking-[0.3em] pl-[0.3em] bg-white/10 rounded-3xl px-[3vw] py-[2vh] text-[clamp(3.5rem,11vw,13rem)] leading-none min-h-[1em]"
      >
        <span aria-hidden>{code}</span>
        <span className="sr-only">TV code: {code.split("").join(" ")}</span>
      </p>
      <p className="text-emerald-300 text-[clamp(1rem,1.6vw,2rem)]">No account needed on the TV. It just shows the races.</p>
    </>
  )
}
