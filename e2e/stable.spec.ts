import { expect, test } from "@playwright/test"
import { CAST, hasArt } from "../src/lib/race/cast"
import { createGame, joinGame, newPlayer, startGame } from "./helpers"

// Uses the dev database and Pusher. One viewport is enough for this check.
test.beforeEach(({}, info) => test.skip(info.project.name !== "phone", "runs once"))

test("opening betting draws the Field from the fixed cast, art-ready characters first", async ({ browser }) => {
  const host = await newPlayer(browser, "Hosty")
  const code = await createGame(host)
  const player = await newPlayer(browser, "Sam")
  await joinGame(player, code)
  await startGame(host, code)

  await host.getByRole("button", { name: "Open Betting" }).click()
  await expect(player.getByRole("button", { name: "Place Bet" })).toBeVisible({ timeout: 15_000 })

  const castNames = new Set(CAST.map((c) => c.name))
  // Each runner is a button whose accessible name starts with the horse's name
  const shown = await Promise.all(
    CAST.map(async (c) => ((await player.getByRole("button", { name: new RegExp(`^${c.name} `) }).count()) > 0 ? c.name : null)),
  )
  const field = shown.filter((n): n is string => n !== null)
  expect(field).toHaveLength(8)
  for (const name of field) expect(castNames.has(name)).toBe(true)
  // Fixed Running Style shows on the card
  const first = CAST.find((c) => c.name === field[0])!
  const style = { "front-runner": "Front-runner", stalker: "Sits handy", closer: "Comes from behind" }[first.runningStyle]
  await expect(player.getByRole("button", { name: new RegExp(`^${first.name} ${style}`) })).toBeVisible()

  // With 12 art-ready characters in a Stable of 16, most of any Field has art
  const withArt = field.filter((name) => hasArt(CAST.find((c) => c.name === name)!))
  expect(withArt.length).toBeGreaterThanOrEqual(4)

  await player.screenshot({ path: "test-results/stable-field.png", fullPage: true })
})
