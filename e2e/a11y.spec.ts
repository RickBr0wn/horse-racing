import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"
import { HORSE_ROW, createGame, joinGame, newPlayer, openBetting, pass, placeBet, startGame, startRace } from "./helpers"

// Accessibility across every screen of a (one-Race) night: axe's WCAG 2.2 AA
// rules, plus tap targets of at least 44px on phones (stricter than WCAG's 24px,
// for thumbs at a party). Uses the dev database and Pusher.
const MIN_TAP = 44

type Finding = { screen: string; rule: string; impact: string; targets: string[] }

async function audit(page: Page, screen: string, findings: Finding[]) {
  // Let entrance animations settle so colours are measured at rest
  await page.waitForTimeout(800)
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()
  for (const v of result.violations) {
    findings.push({ screen, rule: v.id, impact: v.impact ?? "", targets: v.nodes.slice(0, 5).map((n) => `${n.target.join(" ")} :: ${n.failureSummary?.split("\n")[1] ?? ""}`) })
  }
  const small = await page.$$eval("a[href], button, input, select, [role=button], summary", (els, min) =>
    els
      // Next.js's dev tools badge only exists in development
      .filter((el) => !el.closest("nextjs-portal") && el.getAttribute("aria-label") !== "Open Next.js Dev Tools")
      .map((el) => {
        // A checkbox inside its label: the whole label is what you tap
        const label = el.closest("label")
        return el instanceof HTMLInputElement && el.type === "checkbox" && label ? label : el
      })
      .filter((el) => {
        const r = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        if (r.width === 0 || style.visibility === "hidden") return false
        // Links inside a sentence are exempt (WCAG's inline exception)
        if (el.tagName === "A" && style.display === "inline") return false
        return r.width < min || r.height < min
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`),
  MIN_TAP)
  if (small.length) findings.push({ screen, rule: "tap-target-44", impact: "serious", targets: small })
}

test.beforeEach(({}, info) => test.skip(info.project.name !== "phone", "phone screens; the TV is audited at its own size below"))

test("every screen meets WCAG 2.2 AA and has thumb-sized tap targets", async ({ browser }) => {
  test.setTimeout(5 * 60_000)
  const findings: Finding[] = []

  const anon = await (await browser.newContext({ viewport: { width: 412, height: 915 } })).newPage()
  await anon.goto("/")
  await audit(anon, "home", findings)
  await anon.goto("/tv")
  await audit(anon, "tv pairing", findings)
  await anon.goto("/auth/register")
  await audit(anon, "register", findings)
  await anon.goto("/auth/login")
  await audit(anon, "login", findings)

  const host = await newPlayer(browser, "Hosty")
  await audit(host, "lobby", findings)
  await host.goto("/game/new")
  await audit(host, "new game", findings)
  const code = await createGame(host, { raceCount: 1 })
  await audit(host, "game lobby (host)", findings)

  const sam = await newPlayer(browser, "Sam")
  await sam.goto("/game/join")
  await audit(sam, "join", findings)
  await joinGame(sam, code)

  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await tv.goto(`/game/${code}/tv`)
  await expect(tv.getByText(code, { exact: true })).toBeVisible()
  await audit(tv, "tv lobby", findings)

  await startGame(host, code)
  await openBetting(host, sam)
  await audit(sam, "betting", findings)
  // Keyboard focus is visible: tab to the first horse and photograph the ring
  await sam.getByRole("button", { name: HORSE_ROW }).first().focus()
  await sam.screenshot({ path: "test-results/a11y-focus.png" })
  await expect(tv.getByText("Parade ring")).toBeVisible({ timeout: 15_000 })
  await audit(tv, "tv parade ring", findings)

  await sam.getByRole("button", { name: /'s card$/ }).first().click()
  await audit(sam, "horse card front", findings)
  const dialog = sam.getByRole("dialog")
  // The card flips from the keyboard, and its words are readable, not hidden in a label
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused()
  await dialog.getByRole("button", { name: /^See .+'s stats$/ }).focus()
  await sam.keyboard.press("Enter")
  await expect(dialog.getByText("Tipster says:")).toBeVisible()
  // Focus follows the flip instead of falling out of the card
  await expect(dialog.getByRole("button", { name: /^Flip back to / })).toBeFocused()
  // Tab stays inside the dialog: from the last control it wraps to the first
  await dialog.getByRole("button", { name: /^Back .+ at (\d+ to \d+|evens)$/ }).focus()
  await sam.keyboard.press("Tab")
  await expect(dialog.getByRole("button", { name: /^Flip back to / })).toBeFocused()
  await audit(sam, "horse card back", findings)
  await sam.screenshot({ path: "test-results/a11y-card-back.png" })
  await sam.keyboard.press("Escape")
  await expect(dialog).toBeHidden()

  await placeBet(sam, 0, 20)
  await expect(sam.getByText(/£20 each-way on/)).toBeVisible()
  await audit(sam, "bet placed", findings)
  await pass(host)
  await expect(host.getByRole("button", { name: /Start Race/ })).toBeVisible({ timeout: 15_000 })
  await audit(host, "betting closed (host)", findings)
  await startRace(host)
  await expect(sam.locator("img[src$='-run.webp']").first()).toBeVisible({ timeout: 15_000 })
  await audit(sam, "racing", findings)

  await expect(host.getByRole("button", { name: /reveal the winner/i })).toBeVisible({ timeout: 90_000 })
  await audit(sam, "results", findings)
  await audit(tv, "tv results", findings)
  const leaderboardButton = sam.getByRole("button", { name: /Leaderboard/ })
  await leaderboardButton.click()
  await audit(sam, "leaderboard overlay", findings)
  // Escape closes it and hands focus back to the button that opened it
  await sam.keyboard.press("Escape")
  await expect(sam.getByRole("dialog", { name: "Leaderboard" })).toBeHidden()
  await expect(leaderboardButton).toBeFocused()

  await host.getByRole("button", { name: /reveal the winner/i }).click()
  await expect(sam.getByText(/Tonight's winners?/)).toBeVisible({ timeout: 15_000 })
  await audit(sam, "winner", findings)
  await host.getByRole("button", { name: "Final standings" }).click()
  await expect(sam.getByRole("heading", { name: "Final standings" })).toBeVisible({ timeout: 15_000 })
  await audit(sam, "standings", findings)

  if (findings.length) console.log(JSON.stringify(findings, null, 2))
  expect(findings).toEqual([])
})
