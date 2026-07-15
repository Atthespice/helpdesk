import 'dotenv/config'
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  // Each Supabase-backed request currently takes ~2s (fresh connections to the eu-west-1
  // pooler, no warm pool yet — see implementation-plan.md known issues), so a login flow
  // involving a couple of sequential requests needs more than Playwright's 5s default.
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5174',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Reuses the dev server if one's already running (the usual case here), otherwise starts
  // one. The API server (server/) isn't managed here — start it separately.
  webServer: {
    command: 'bun run dev',
    url: process.env.E2E_BASE_URL ?? 'http://localhost:5174',
    reuseExistingServer: true,
    timeout: 30_000,
  },
})
