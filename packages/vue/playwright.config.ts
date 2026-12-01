import { defineConfig, devices } from '@playwright/test'

const PORT = 5183

// The whole-system checks: every example file, shown alone by the gallery, in three browser
// engines. The component tests beside each component run in Chromium only. These are the ones
// that find what differs between engines.
export default defineConfig({
  testDir: './e2e',
  // The Nuxt fixture has its own server, and so its own config: `playwright.nuxt.config.ts`.
  testIgnore: 'nuxt.spec.ts',
  // The suite has to pass on a machine that is busy with other work. Two browsers run at a time,
  // and a test, a retrying assertion, an action and a page load each get the time a browser under
  // load needs. A test that would pass still finishes as soon as it can. Nothing is retried: a
  // retry would pass a test whose assertion fails some of the time.
  workers: 2,
  fullyParallel: false,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  // A test marked `only` would leave the rest of the checks out and still pass.
  forbidOnly: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `pnpm exec vite --mode gallery --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // Never whatever already answers on the port: the checks run against this checkout's gallery.
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
