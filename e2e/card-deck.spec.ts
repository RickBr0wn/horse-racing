import { expect, test } from "@playwright/test"
import { HORSE_ROW, createGame, joinGame, newPlayer, openBetting, startGame } from "./helpers"

// Milestone 6: the horse card in the real Bet flow. Uses the dev database and Pusher.
test("open a card, back the horse, then change and cancel the Bet", async ({ browser }, info) => {
  test.setTimeout(120_000)
  const host = await newPlayer(browser, "Hosty")
  const code = await createGame(host)
  const player = await newPlayer(browser, "Sam")
  await joinGame(player, code)
  await startGame(host, code)
  await openBetting(host, player)
  if (info.project.name === "tv") await player.setViewportSize({ width: 1920, height: 1080 })

  // Open the second horse's card
  const cardButtons = player.getByRole("button", { name: /'s card$/ })
  await expect(cardButtons).toHaveCount(8)
  await cardButtons.nth(1).click()
  const dialog = player.getByRole("dialog")
  await expect(dialog).toBeVisible()
  const backButton = dialog.getByRole("button", { name: /^Back .+ at (\d+ to \d+|evens)$/ })
  // Its text carries the odds twice (shown, then spoken), so take the name only
  const horseName = (await backButton.textContent())!.match(/^Back (.+?) at \d+\/\d+/)![1]
  await player.screenshot({ path: `test-results/card-front-${info.project.name}.png` })

  // Flip to the stats and back again
  await dialog.getByRole("button", { name: `Show ${horseName}'s stats` }).click()
  await expect(dialog.getByText("Tipster says:")).toBeVisible()
  await player.waitForTimeout(600)
  await player.screenshot({ path: `test-results/card-back-${info.project.name}.png` })

  // Escape closes; reopen and back the horse
  await player.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await cardButtons.nth(1).click()
  await dialog.getByRole("button", { name: /^Back / }).click()
  await expect(dialog).toBeHidden()
  await expect(player.getByRole("button", { name: new RegExp(`^${horseName} `), pressed: true })).toBeVisible()

  await player.getByRole("spinbutton").fill("20")
  await player.getByRole("button", { name: "Place Bet" }).click()
  await expect(player.getByText(`£20 each-way on ${horseName}`)).toBeVisible()

  // Change to the first horse for £30
  await player.getByRole("button", { name: "Change" }).click()
  await player.getByRole("button", { name: HORSE_ROW }).first().click()
  await player.getByRole("spinbutton").fill("30")
  await player.getByRole("button", { name: "Save changes" }).click()
  await expect(player.getByText(/£30 each-way on/)).toBeVisible()

  // Cancel, and the list is back
  await player.getByRole("button", { name: "Cancel Bet" }).click()
  await expect(player.getByRole("button", { name: "Place Bet" })).toBeVisible()
})
