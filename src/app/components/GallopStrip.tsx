/* eslint-disable @next/next/no-img-element -- pre-sized WebP from `pnpm art` */
import { CAST, artFor, hasArt } from "@/lib/race/cast"

// The welcome screen's one big moment: members of the cast gallop in across a
// strip of turf under the bunting and pull up in a line-up. It plays once on
// load; with reduced motion they're simply standing in the line-up.
const LINE_UP = ["Copper Kettle", "Lady Fortune", "Mince Pie Runner", "Midnight Thunder"]
// Lane (distance from the bottom, as a share of the strip), size, entrance
// stagger, and where each one pulls up
// Far lanes sit higher and smaller, near lanes lower and bigger, all on the turf
const LANES = [
  { bottom: "40%", width: "38%", delay: "0s", still: "2%", near: false },
  { bottom: "6%", width: "48%", delay: "0.25s", still: "24%", near: true },
  { bottom: "36%", width: "36%", delay: "0.5s", still: "52%", near: false },
  { bottom: "2%", width: "46%", delay: "0.75s", still: "58%", near: true },
]
const BUNTING = ["#fbbf24", "#f43f5e", "#38bdf8", "#a3e635", "#f5f5f4"]

// height: Tailwind classes for the strip's height, when a page needs it shorter
export default function GallopStrip({ height = "h-[46vh] min-h-64 max-h-[28rem]" }: { height?: string }) {
  // Prefer the named line-up; fill from anyone else with art, so it never runs empty
  const withArt = CAST.filter(hasArt).map((c) => c.name)
  const runners = [...LINE_UP.filter((n) => withArt.includes(n)), ...withArt.filter((n) => !LINE_UP.includes(n))].slice(0, LANES.length)

  return (
    <div className={`relative ${height} overflow-hidden`} aria-hidden>
      {/* Bunting along the top */}
      <svg className="absolute inset-x-0 top-0 w-full h-8" viewBox="0 0 400 32" preserveAspectRatio="none">
        <path d="M0 4 Q100 18 200 4 T400 4" stroke="#f5f5f4" strokeOpacity="0.5" strokeWidth="1" fill="none" />
        {Array.from({ length: 16 }, (_, i) => {
          const x = 12 + i * 25
          const y = 4 + 7 * Math.sin(((x % 200) / 200) * Math.PI)
          return <path key={i} d={`M${x - 7} ${y} L${x + 7} ${y} L${x} ${y + 14} Z`} fill={BUNTING[i % BUNTING.length]} />
        })}
      </svg>
      {/* The turf, with the white rail running along it */}
      <div className="absolute inset-x-0 bottom-0 h-[80%] bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 rounded-t-[50%_14%]" />
      <div className="absolute inset-x-0 bottom-[76%] h-1 bg-stone-100/80" />
      {runners.map((name, i) => {
        const art = artFor(name)!
        const lane = LANES[i]
        return (
          <div
            key={name}
            className="absolute animate-gallop-in motion-reduce:animate-none"
            style={{ bottom: lane.bottom, width: lane.width, maxWidth: lane.near ? 300 : 230, left: lane.still, "--still": lane.still, animationDelay: lane.delay, zIndex: lane.near ? 2 : 1 } as React.CSSProperties}
          >
            <img
              src={art.run}
              alt=""
              width={640}
              height={512}
              className="w-full h-auto drop-shadow-[0_6px_0_rgba(0,0,0,0.25)] animate-gallop-bob motion-reduce:animate-none"
              style={{ animationDelay: lane.delay }}
            />
          </div>
        )
      })}
    </div>
  )
}
