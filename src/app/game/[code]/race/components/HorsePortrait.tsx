// A horse's head in a ring of its lane colour. Characters still waiting for
// art get the lane colour and their initial instead.
/* eslint-disable @next/next/no-img-element -- pre-sized WebP from `pnpm art` */
import { artFor } from "@/lib/race/cast"

type Props = { name: string; colour: string; size?: number }

export default function HorsePortrait({ name, colour, size = 40 }: Props) {
  const art = artFor(name)
  const ring = Math.max(2, Math.round(size / 14))
  return (
    <span
      className="relative inline-grid place-items-center rounded-full flex-shrink-0 overflow-hidden bg-emerald-900"
      style={{ width: size, height: size, boxShadow: `0 0 0 ${ring}px ${colour}` }}
      aria-hidden
    >
      {art ? (
        <img src={art.portrait} alt="" width={size} height={size} className="w-full h-full object-cover scale-[1.15]" loading="lazy" draggable={false} />
      ) : (
        <span className="w-full h-full grid place-items-center font-black text-white" style={{ background: colour, fontSize: size * 0.45 }}>
          {name.charAt(0)}
        </span>
      )}
    </span>
  )
}
