type Player = { id: string; name: string }

type Props = {
  players: Player[]
  bettedPlayerIds: string[]
}

export default function PlayerBetStatus({ players, bettedPlayerIds }: Props) {
  const bettedSet = new Set(bettedPlayerIds)

  return (
    <div className="bg-white/10 rounded-2xl p-5">
      <p className="text-emerald-300 text-sm font-medium mb-4">
        Bets placed ({bettedPlayerIds.length}/{players.length})
      </p>
      <ul className="space-y-2">
        {players.map((player) => {
          const hasBet = bettedSet.has(player.id)
          return (
            <li key={player.id} className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-amber-400 flex items-center justify-center text-emerald-950 text-sm font-bold flex-shrink-0">
                {player.name[0].toUpperCase()}
              </div>
              <span className="text-white text-sm font-medium flex-1">{player.name}</span>
              {hasBet ? (
                <span className="text-emerald-400 text-sm">✓</span>
              ) : (
                <span className="text-white/30 text-sm">...</span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
