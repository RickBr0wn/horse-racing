import { expect, test } from "@playwright/test"
import { createGame, joinGame, newPlayer, openBetting, pass, placeBet, startGame, startRace } from "./helpers"

// Frame times during a race on a slowed-down phone (Chrome CPU throttling,
// roughly a mid-range Android). Uses the dev database and Pusher. Run against
// a production build for real numbers: `pnpm build && pnpm start -p 3100`.
test("the race runs smoothly on a mid-range phone", async ({ browser }, info) => {
  test.skip(info.project.name !== "phone", "phone only")
  test.setTimeout(120_000)
  const host = await newPlayer(browser, "Hosty")
  const code = await createGame(host)
  const player = await newPlayer(browser, "Sam")
  await joinGame(player, code)
  await startGame(host, code)
  await openBetting(host, player)
  await placeBet(player, 0, 50)
  await pass(host)

  const cdp = await player.context().newCDPSession(player)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.CPU_THROTTLE ?? 4) })
  await startRace(host)
  await expect(player.locator("img[src$='-run.webp']").first()).toBeVisible({ timeout: 15_000 })
  await player.waitForTimeout(3500) // countdown

  const frames: number[] = await player.evaluate(
    () => new Promise((resolve) => {
      const deltas: number[] = []
      let last = performance.now()
      const end = last + 8000
      const tick = (now: number) => {
        deltas.push(now - last)
        last = now
        if (now < end) requestAnimationFrame(tick)
        else resolve(deltas)
      }
      requestAnimationFrame(tick)
    }),
  )
  const sorted = [...frames].sort((a, b) => a - b)
  const p95 = sorted[Math.floor(sorted.length * 0.95)]
  const janky = frames.filter((d) => d > 50).length / frames.length
  const fps = (frames.length / 8).toFixed(0)
  console.log(`race frames: ${fps} fps, p95 ${p95.toFixed(1)} ms, ${(janky * 100).toFixed(1)}% over 50 ms`)
  info.annotations.push({ type: "perf", description: `${fps} fps, p95 ${p95.toFixed(1)} ms, ${(janky * 100).toFixed(1)}% janky` })
  expect(p95).toBeLessThan(50)
  expect(janky).toBeLessThan(0.05)
})
