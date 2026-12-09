// Shared steps for end-to-end tests. Each Player gets their own browser
// context (separate cookies), like separate phones round the room.
import { expect, type Browser, type Page } from "@playwright/test"

const PASSWORD = "e2e-password-123"
let counter = 0

// A fresh account each run, so tests never collide in the dev database
export async function newPlayer(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext()
  const page = await context.newPage()
  const email = `e2e-${Date.now()}-${process.pid}-${counter++}@example.test`
  await page.goto("/auth/register")
  await page.getByLabel("Your name").fill(name)
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD)
  await page.getByLabel(/confirm/i).fill(PASSWORD)
  await page.getByRole("button", { name: /create account/i }).click()
  await expect(page).toHaveURL(/\/auth\/login/)
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password").fill(PASSWORD)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(/\/lobby/)
  return page
}

// Host creates a Game with default settings; returns its code
export async function createGame(host: Page, opts: { raceCount?: number; startingPounds?: number } = {}): Promise<string> {
  await host.goto("/game/new")
  if (opts.raceCount) await host.getByLabel(/races/i).fill(String(opts.raceCount))
  if (opts.startingPounds) await host.getByLabel(/starting balance/i).fill(String(opts.startingPounds))
  await host.getByRole("button", { name: "Create Game" }).click()
  // A cold dev server compiles the Game page on first visit: allow for it
  await expect(host).toHaveURL(/\/game\/[A-Z0-9]{6}$/, { timeout: 15_000 })
  return host.url().split("/").pop()!
}

export async function joinGame(player: Page, code: string) {
  await player.goto("/game/join")
  await player.getByLabel("Game code").fill(code)
  await player.getByRole("button", { name: "Join Game" }).click()
  await expect(player).toHaveURL(new RegExp(`/game/${code}$`))
}

export async function startGame(host: Page, code: string) {
  await expect(async () => {
    await host.getByRole("button", { name: /start race night/i }).click({ timeout: 3000 })
    await expect(host).toHaveURL(new RegExp(`/game/${code}/race`), { timeout: 3000 })
  }).toPass({ timeout: 20_000 })
  await host.waitForLoadState("networkidle")
}

export async function openBetting(host: Page, ...players: Page[]) {
  // A click before the page hydrates does nothing, so retry until it takes
  await expect(async () => {
    const button = host.getByRole("button", { name: /^Open Betting/ })
    if (await button.isVisible()) await button.click()
    await expect(host.getByRole("button", { name: "Pass" })).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 20_000 })
  for (const p of [host, ...players]) await expect(p.getByRole("button", { name: "Pass" })).toBeVisible({ timeout: 15_000 })
}

// A horse's button in the betting list: its name ends with the odds as a screen
// reader says them ("8 to 1", "evens")
export const HORSE_ROW = / (\d+ to \d+|evens)$/

// Back a horse by its position in the list (0 = first), each-way
export async function placeBet(player: Page, index: number, pounds: number) {
  await player.getByRole("button", { name: HORSE_ROW }).nth(index).click()
  await player.getByRole("spinbutton").fill(String(pounds))
  await player.getByRole("button", { name: "Place Bet" }).click()
}

export async function pass(player: Page) {
  await player.getByRole("button", { name: "Pass" }).click()
}

// Once everyone has acted, betting closes by itself; the Host starts the Race
export async function startRace(host: Page) {
  await host.getByRole("button", { name: /Start Race/ }).click({ timeout: 15_000 })
}

// The Balance shown under the betting list, in pounds
export async function balanceOf(player: Page): Promise<number> {
  const text = await player.getByText(/^Balance: £/).textContent()
  return Number(text!.replace(/[^\d.]/g, ""))
}

// Position in the list of the horse with the longest odds (least likely to place),
// read from each row's data-odds ("25/1")
export async function longestOddsIndex(player: Page): Promise<number> {
  const rows = player.getByRole("button", { name: HORSE_ROW })
  const odds: number[] = []
  for (const row of await rows.all()) {
    const [a, b] = (await row.locator("[data-odds]").getAttribute("data-odds"))!.split("/").map(Number)
    odds.push(a / b)
  }
  return odds.indexOf(Math.max(...odds))
}
