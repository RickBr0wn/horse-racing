// The shared screen: the TV in the room shows the race and the results while
// Players bet on their phones. Display only, and opened with just the Game
// code, so a TV browser doesn't need anyone to sign in. It sees exactly what
// every Player sees (loadRoomState's allow-list): never finishing positions
// before the Race starts, and never who backed what before betting closes.
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import QRCode from "qrcode"
import { prisma } from "@/lib/prisma"
import { finalStandings } from "@/lib/race/settlement"
import { loadRoomState } from "../race/load"
import TvRoom from "./TvRoom"

type Props = { params: Promise<{ code: string }> }

export async function generateMetadata({ params }: Props) {
  const { code } = await params
  return { title: `Race Night on the TV · ${code.toUpperCase()}` }
}

export default async function TvPage({ params }: Props) {
  const { code } = await params
  const game = await prisma.game.findUnique({
    where: { code: code.toUpperCase() },
    include: { players: { include: { user: true }, orderBy: { id: "asc" } } },
  })
  if (!game) notFound()

  const room = await loadRoomState(game, null)
  const players = game.players.map((p) => ({ id: p.id, name: p.user.name, balance: p.balance }))

  // Where phones go to join: this site's own address, so it works on previews too
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")
  const joinUrl = `${proto}://${host}/game/join?code=${game.code}`
  const qrSvg = await QRCode.toString(joinUrl, { type: "svg", margin: 1, color: { dark: "#022c22", light: "#ffffff" } })

  return (
    <TvRoom
      game={{ id: game.id, code: game.code, raceCount: game.raceCount, startingMoney: game.startingMoney, status: game.status }}
      initialPlayers={players}
      room={room}
      initialStandings={game.status === "COMPLETE" ? finalStandings(players) : null}
      joinUrl={joinUrl}
      qrSvg={qrSvg}
    />
  )
}
