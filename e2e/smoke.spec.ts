import { expect, test } from "@playwright/test"

// Proves the setup works. The full night (Host plus 3 Players) comes later.
test("the home page offers sign-up and sign-in", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Race Night" })).toBeVisible()
  await expect(page.getByText("No real money")).toBeVisible()
  await page.getByRole("link", { name: "Create account" }).click()
  await expect(page).toHaveURL(/\/auth\/register/)
  await expect(page.getByLabel("Your name")).toBeVisible()
})
