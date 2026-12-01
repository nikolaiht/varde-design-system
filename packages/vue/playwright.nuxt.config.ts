import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

const PORT = 5184

// The package inside a Nuxt application: the fixture in `test/fixtures/nuxt-app` is built for
// production and the build is served, as an application that installed `@varde/vue` would be.
// The fixture resolves the package to its `dist/`, so `pnpm run build` comes first; the
// `test:e2e` script sees to that. The gallery's checks have their own config and their own port.
export default defineConfig({
  testDir: './e2e',
  testMatch: 'nuxt.spec.ts',
  // As in `playwright.config.ts`: the suite has to pass on a machine that is busy with other
  // work, so the tests run one at a time with the time a browser under load needs, and nothing
  // is retried.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  forbidOnly: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
  },
  // Server rendering and hydration are Vue's work and the same in every engine. What differs
  // between engines is checked on the gallery, in three of them.
  projects: [{ name: 'nuxt', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm exec nuxt build && node .output/server/index.mjs',
    cwd: fileURLToPath(new URL('./test/fixtures/nuxt-app', import.meta.url)),
    env: { PORT: String(PORT), HOST: 'localhost' },
    url: `http://localhost:${PORT}`,
    // Never whatever already answers on the port: the test runs against this checkout's build.
    reuseExistingServer: false,
    timeout: 300_000,
  },
})
