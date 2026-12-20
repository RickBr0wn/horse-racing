import { expect, test } from "@playwright/test"
import { createGame, joinGame, newPlayer, openBetting, pass, placeBet, startGame, startRace } from "./helpers"

// The shared screen, opened with only the Game code (no sign-in), followed
// through one whole Race. Uses the dev database and Pusher.
test.beforeEach(({}, info) => test.skip(info.project.name !== "tv", "the TV screen is a TV-sized test"))

test("the TV follows a Race: lobby with QR, parade ring, bets, race, results", async ({ browser, request }) => {
  test.setTimeout(180_000)
  const host = await newPlayer(browser, "Hosty")
  const code = await createGame(host)
  await host.setViewportSize({ width: 412, height: 915 })
  await expect(host.getByRole("link", { name: /open the TV screen/i })).toHaveAttribute("href", `/game/${code}/tv`)
  await host.screenshot({ path: "test-results/tv-phone-lobby.png", fullPage: true })

  // A separate, signed-out browser: the TV in the corner of the room
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  // Listen in on the commentator, and catch anything sound breaks
  await tv.addInitScript(() => {
    const said: string[] = []
    ;(window as unknown as { said: string[] }).said = said
    const speak = window.speechSynthesis.speak.bind(window.speechSynthesis)
    window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { said.push(u.text); speak(u) }
  })
  const errors: string[] = []
  tv.on("pageerror", (e) => errors.push(e.message))
  await tv.goto(`/game/${code}/tv`)
  // Sound is on by default on the TV, but the browser needs one tap
  await tv.getByRole("button", { name: "Tap for sound" }).click()
  await expect(tv.getByRole("button", { name: "Sound on" })).toBeVisible()
  await expect(tv.getByText(code, { exact: true })).toBeVisible()
  await expect(tv.locator("svg").first()).toBeVisible()
  await expect(tv.getByText(/No real money, ever/)).toBeVisible()
  await tv.screenshot({ path: "test-results/tv-lobby.png" })

  const player = await newPlayer(browser, "Sam")
  await joinGame(player, code)
  await expect(tv.getByText("Hosty · Sam", { exact: true })).toBeVisible({ timeout: 15_000 })

  await startGame(host, code)
  await openBetting(host, player)

  // Parade ring: every runner walks round with its odds
  await expect(tv.getByText("Parade ring")).toBeVisible({ timeout: 15_000 })
  await expect(tv.getByText(/\d+\/\d+$/).first()).toBeVisible()
  await tv.waitForTimeout(1500)
  await tv.screenshot({ path: "test-results/tv-parade.png" })

  // While betting is open, a fresh load of the TV must not carry the result
  const html = await (await request.get(`/game/${code}/tv`)).text()
  expect(html).not.toContain("finishOrder")
  expect(html).not.toContain("finishPosition")

  await placeBet(player, 0, 50)
  await expect(tv.getByText("1 of 2 in")).toBeVisible({ timeout: 15_000 })
  await pass(host)

  await expect(tv.getByText("Betting closed")).toBeVisible({ timeout: 15_000 })
  await expect(tv.getByText("is sitting this one out")).toBeVisible()
  await tv.screenshot({ path: "test-results/tv-closed.png" })

  await startRace(host)
  await expect(tv.locator("img[src$='-run.webp']").first()).toBeVisible({ timeout: 15_000 })
  // Every phone goes in a pocket: the TV alone must get the Race settled
  await player.close()
  await host.close()
  await tv.waitForTimeout(9000)
  await tv.screenshot({ path: "test-results/tv-race.png" })

  // A marathon runs about a minute on screen
  await expect(tv.getByText("Who won what")).toBeVisible({ timeout: 90_000 })
  // The commentator called the Race, starting with the off
  // (ignoring the silent, empty line the sound button speaks to unlock iOS)
  const said = (await tv.evaluate(() => (window as unknown as { said: string[] }).said)).filter(Boolean)
  expect(said.length).toBeGreaterThan(3)
  expect(said[0]).toMatch(/off|away|fly open/)
  expect(errors).toEqual([])
  await expect(tv.getByText("🏆 Leaderboard")).toBeVisible()
  await tv.screenshot({ path: "test-results/tv-results.png" })
})

test("refreshing after the last Race shows its result, not the winner", async ({ browser }) => {
  test.setTimeout(150_000)
  const host = await newPlayer(browser, "Hosty")
  const code = await createGame(host, { raceCount: 1 })
  const player = await newPlayer(browser, "Sam")
  await joinGame(player, code)
  await startGame(host, code)
  await openBetting(host, player)
  await placeBet(player, 0, 50)
  await pass(host)
  await startRace(host)
  await expect(host.getByRole("button", { name: /reveal/i })).toBeVisible({ timeout: 60_000 })

  // Every screen reloads before the Host reveals the winner
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await tv.goto(`/game/${code}/tv`)
  await expect(tv.getByText("Who won what")).toBeVisible()
  await expect(tv.getByText("Final standings")).toHaveCount(0)
  await player.reload()
  await expect(player.getByText("Final standings")).toHaveCount(0)
  await host.reload()
  await host.getByRole("button", { name: /reveal/i }).click()
  await expect(tv.getByText("Tonight's winner")).toBeVisible({ timeout: 15_000 })
})

test("a TV pairs with the Host's Game using a 4-letter code, no sign-in", async ({ browser }) => {
  test.setTimeout(120_000)
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await tv.goto("/")
  await tv.getByRole("link", { name: /Open the TV screen/ }).click()
  await expect(tv).toHaveURL(/\/tv$/)
  const tvCode = (await tv.getByTestId("tv-code").locator("[aria-hidden]").innerText()).trim()
  expect(tvCode).toMatch(/^[A-Z]{4}$/)
  await tv.screenshot({ path: "test-results/tv-pairing.png" })

  const host = await newPlayer(browser, "Hosty")
  const code = await createGame(host)
  await host.setViewportSize({ width: 412, height: 915 })
  const box = host.getByLabel("📺 Connect a TV")

  // A code no TV is showing is caught, not sent into the void
  await box.fill(tvCode === "KMTX" ? "KMTY" : "KMTX")
  await host.getByRole("button", { name: "Connect", exact: true }).click()
  await expect(host.getByText(/^No TV is showing [A-Z]{4}\. Check the letters on the TV\.$/)).toBeVisible()

  await box.fill(tvCode.toLowerCase())
  await host.getByRole("button", { name: "Connect", exact: true }).click()
  await expect(host.getByText("Connected. The TV is showing your Game.")).toBeVisible({ timeout: 15_000 })
  await expect(tv).toHaveURL(new RegExp(`/game/${code}/tv$`), { timeout: 15_000 })
  await expect(tv.getByText(code, { exact: true })).toBeVisible()
  await host.screenshot({ path: "test-results/tv-pairing-phone.png", fullPage: true })
})
