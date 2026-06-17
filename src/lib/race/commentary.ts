import type { CommentaryLine, Horse } from "./types"

const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]

export function generateCommentary(
  horses: Horse[],
  finishOrder: string[]
): CommentaryLine[] {
  const byId = Object.fromEntries(horses.map((h) => [h.id, h]))
  const winner = byId[finishOrder[0]]
  const second = byId[finishOrder[1]]
  const favourite = [...horses].sort((a, b) => a.decimalOdds - b.decimalOdds)[0]

  const earlyLeader = pick(horses.slice(0, 3).length ? horses : [horses[0]])
  const midChallenger = byId[finishOrder[Math.floor(finishOrder.length / 2)]] ?? second

  const lines: CommentaryLine[] = [
    {
      time: 0,
      text: pick([
        "And they're off!",
        "The gates are open — they're away!",
        "They're racing!",
      ]),
    },
    {
      time: 0.15,
      text: pick([
        `${earlyLeader.name} takes the early lead!`,
        `${earlyLeader.name} out in front from the start!`,
        `${favourite.name} is the favourite — can they deliver?`,
      ]),
    },
    {
      time: 0.35,
      text: pick([
        `${midChallenger.name} making a move on the outside!`,
        `The field is bunching up — this is anyone's race!`,
        `${second.name} is closing in fast!`,
        `${favourite.name} is being pressured here!`,
      ]),
    },
    {
      time: 0.6,
      text: pick([
        `Halfway and ${winner.name} is looking strong!`,
        `${winner.name} surging towards the front!`,
        `It's heating up! ${winner.name} and ${second.name} head to head!`,
        `The crowd is on their feet as they enter the final stages!`,
      ]),
    },
    {
      time: 0.8,
      text: pick([
        `Final furlong! ${winner.name} digging deep!`,
        `${winner.name} has taken the lead — can anyone catch them?`,
        `${second.name} giving everything but ${winner.name} won't be denied!`,
        `Into the home straight — ${winner.name} pulling clear!`,
      ]),
    },
    {
      time: 1,
      text: pick([
        `${winner.name} wins it! What a race!`,
        `${winner.name} takes the race — tremendous performance!`,
        `It's ${winner.name}! ${second.name} in second — incredible finish!`,
        `${winner.name} crosses the line first! The punters go wild!`,
      ]),
    },
  ]

  return lines
}
