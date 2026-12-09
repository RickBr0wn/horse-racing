import { defineConfig, devices } from "@playwright/test"

// End-to-end tests run locally against the dev database and real Pusher, using
// the credentials in .env. Not in CI yet: CI has no Neon or Pusher secrets.
const PORT = 3100

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: false,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "tv", use: { viewport: { width: 1920, height: 1080 } } },
  ],
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
