import { expect, test } from "@playwright/test"
import { createGame, joinGame, newPlayer, openBetting, pass, placeBet, startGame, startRace } from "./helpers"

// Visual check of the character art in the chase cam. Saves screenshots to
// test-results/ for the PR. Uses the dev database and Pusher.
test("the race shows the character art with lane-coloured saddle cloths", async ({ browser }, info) => {
  test.setTimeout(150_000)
  const host = await newPlayer(browser, "Hosty")
  const code = await createGame(host)
  const player = await newPlayer(browser, "Sam")
  await joinGame(player, code)
  await startGame(host, code)
  await openBetting(host, player)
  await player.screenshot({ path: `test-results/betting-${info.project.name}.png`, fullPage: true })
  await placeBet(player, 0, 50)
  await player.screenshot({ path: `test-results/bet-placed-${info.project.name}.png` })
  await pass(host)
  await startRace(host)

  const viewer = info.project.name === "tv" ? host : player
  // The TV run also checks the reduced-motion path (no bob, rock or flash)
  if (info.project.name === "tv") await viewer.emulateMedia({ reducedMotion: "reduce" })
  await viewer.setViewportSize(info.project.name === "tv" ? { width: 1920, height: 1080 } : { width: 412, height: 915 })
  const runners = viewer.locator("img[src^='/art/stable/'][src$='-run.webp']")
  await expect(runners.first()).toBeVisible({ timeout: 15_000 })
  // In the stalls: the YOU badge must be fully on screen
  if (viewer === player) {
    await viewer.screenshot({ path: `test-results/race-art-${info.project.name}-0.png` })
    const badge = await viewer.getByText("YOU", { exact: true }).boundingBox()
    expect(badge?.x ?? -1).toBeGreaterThanOrEqual(0)
  }
  for (const [i, wait] of [4000, 8000, 9000].entries()) {
    await viewer.waitForTimeout(wait)
    await viewer.screenshot({ path: `test-results/race-art-${info.project.name}-${i + 1}.png` })
  }
  // A marathon runs about a minute on screen
  await expect(viewer.getByText("Finish order")).toBeVisible({ timeout: 90_000 })
  await viewer.screenshot({ path: `test-results/results-${info.project.name}.png`, fullPage: true })
  // every art image actually loaded
  const broken = await viewer.locator("img[src^='/art/stable/']").evaluateAll((imgs) =>
    (imgs as HTMLImageElement[]).filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.src))
  expect(broken).toEqual([])
})
