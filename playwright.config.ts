import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:8788'
const study = '**/study.spec.ts'

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  failOnFlakyTests: true,
  // The full 30- and 25-question flows take about as long as all other tests.
  projects: [
    { name: 'study', testMatch: study },
    { name: 'other', testIgnore: study },
  ],
  workers: 1,
  timeout: 120_000,
  use: { ...devices['iPhone 13'], baseURL, javaScriptEnabled: false },
  webServer: {
    command: 'node scripts/test-server.mjs',
    url: baseURL,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
})
