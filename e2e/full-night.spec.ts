import { expect, test, type Page } from "@playwright/test"
import {
  HORSE_ROW, balanceOf, createGame, joinGame, longestOddsIndex, newPlayer, openBetting, pass, placeBet, startGame, startRace,
} from "./helpers"

// A whole Race Night, start to finish: a Host and three Players on their own
// phones, every Race, a Bet change, a refresh mid-Race, a Bailout and the end
// of the Game. Uses the dev database and Pusher, like the other specs.
//
// The Bailout: Ann and Joe start on £100 and go all in, bar £5, on the longest
// odds every Race. When their horse misses the places they're left under the
// £10 minimum Stake and get bailed out. Both missing in every Race of four is
// vanishingly unlikely (the outsider rarely places), so the test asserts that
// at least one Bailout happened across the night.
const RACES = 4

test.beforeEach(({}, info) => test.skip(info.project.name !== "phone", "the night is played on phones"))

test("a full night: four Races, a Bet change, a refresh mid-Race, a Bailout, the winner", async ({ browser }) => {
  test.setTimeout(10 * 60_000)

  const host = await newPlayer(browser, "Hosty")
  const code = await createGame(host, { raceCount: RACES, startingPounds: 100 })
  const sam = await newPlayer(browser, "Sam")
  const ann = await newPlayer(browser, "Ann")
  const joe = await newPlayer(browser, "Joe")
  for (const p of [sam, ann, joe]) await joinGame(p, code)
  await expect(host.getByText("Joe")).toBeVisible({ timeout: 15_000 })
  await startGame(host, code)
  for (const p of [sam, ann, joe]) await expect(p).toHaveURL(new RegExp(`/game/${code}/race`), { timeout: 15_000 })

  const goAllIn = async (p: Page) => {
    const pounds = Math.floor(await balanceOf(p)) - 5
    await placeBet(p, await longestOddsIndex(p), pounds)
    // Shown as the app shows money: £1,579, not £1579
    await expect(p.getByText(`£${pounds.toLocaleString("en-GB")} each-way on`)).toBeVisible({ timeout: 15_000 })
  }

  let bailouts = 0
  for (let n = 1; n <= RACES; n++) {
    await openBetting(host, sam, ann, joe)

    // Race 1: Sam backs one horse, then changes his mind before betting closes
    if (n === 1) {
      await placeBet(sam, 0, 20)
      await expect(sam.getByText(/£20 each-way on/)).toBeVisible({ timeout: 15_000 })
      await sam.getByRole("button", { name: "Change" }).click()
      await sam.getByRole("button", { name: HORSE_ROW }).nth(1).click()
      await sam.getByRole("spinbutton").fill("30")
      await sam.getByRole("button", { name: "Save changes" }).click()
      await expect(sam.getByText(/£30 each-way on/)).toBeVisible({ timeout: 15_000 })
    } else {
      await placeBet(sam, 0, 10)
    }
    await goAllIn(ann)
    await goAllIn(joe)
    // The Host is the last to act, which closes betting by itself
    await pass(host)
    await startRace(host)
    for (const p of [host, sam, ann, joe]) {
      await expect(p.locator("img[src$='-run.webp']").first()).toBeVisible({ timeout: 15_000 })
    }

    // Race 2: Ann's phone refreshes mid-Race and picks the Race back up
    if (n === 2) {
      await ann.waitForTimeout(4000)
      await ann.reload()
      await expect(ann.locator("img[src$='-run.webp']").first()).toBeVisible({ timeout: 15_000 })
    }

    // Results on every screen, including the refreshed one
    const next = n < RACES ? new RegExp(`^Open Betting: Race ${n + 1}`) : /reveal the winner/i
    await expect(host.getByRole("button", { name: next })).toBeVisible({ timeout: 90_000 })
    for (const p of [sam, ann, joe]) {
      await expect(p.getByRole("heading", { name: `Race ${n} of ${RACES}` })).toBeVisible({ timeout: 15_000 })
    }
    if (n === 1) await sam.screenshot({ path: "test-results/night-results.png", fullPage: true })

    for (const p of [ann, joe]) {
      if (await p.getByText(/^Bailout!/).isVisible()) {
        bailouts++
        if (bailouts === 1) await p.screenshot({ path: "test-results/night-bailout.png", fullPage: true })
      }
    }
  }
  expect(bailouts, "Ann or Joe should have been bailed out at least once").toBeGreaterThan(0)

  // The end of the night: the Host reveals the winner, then the final standings
  await host.getByRole("button", { name: /reveal the winner/i }).click()
  for (const p of [host, sam, ann, joe]) {
    await expect(p.getByText(/Tonight's winners?/)).toBeVisible({ timeout: 15_000 })
  }
  await sam.screenshot({ path: "test-results/night-winner.png", fullPage: true })
  await host.getByRole("button", { name: "Final standings" }).click()
  for (const p of [host, sam, ann, joe]) {
    await expect(p.getByRole("heading", { name: "Final standings" })).toBeVisible({ timeout: 15_000 })
  }
  for (const name of ["Hosty", "Sam", "Ann", "Joe"]) await expect(sam.getByText(name, { exact: true }).first()).toBeVisible()
  await sam.screenshot({ path: "test-results/night-standings.png", fullPage: true })

  // A refresh after the reveal lands on the standings, not back on "waiting for the Host"
  await joe.reload()
  await expect(joe.getByRole("heading", { name: "Final standings" })).toBeVisible({ timeout: 15_000 })
})
