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
export async function createGame(host: Page, opts: { raceCount?: number } = {}): Promise<string> {
  await host.goto("/game/new")
  if (opts.raceCount) await host.getByLabel(/races/i).fill(String(opts.raceCount))
  await host.getByRole("button", { name: "Create Game" }).click()
  await expect(host).toHaveURL(/\/game\/[A-Z0-9]{6}$/)
  return host.url().split("/").pop()!
}

export async function joinGame(player: Page, code: string) {
  await player.goto("/game/join")
  await player.getByLabel("Game code").fill(code)
  await player.getByRole("button", { name: "Join Game" }).click()
  await expect(player).toHaveURL(new RegExp(`/game/${code}$`))
}

export async function startGame(host: Page, code: string) {
  await host.getByRole("button", { name: /start race night/i }).click()
  await expect(host).toHaveURL(new RegExp(`/game/${code}/race`))
}
