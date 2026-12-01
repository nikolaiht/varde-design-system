import { defineConfig, devices } from '@playwright/test'

const PORT = 5185

// The site as it is published: generated to static files, which `e2e/serve.ts` serves. The site
// reads the built packages, so `pnpm build` at the root comes first. Before the site is generated,
// the screens of the stored eval runs are rendered into its public files, once for the whole
// suite: `pnpm run render`, which builds each run and takes some minutes the first time, and
// leaves a run it has rendered before as it is. The checks of the components
// have their own configs and ports, in `packages/vue`.
export default defineConfig({
  testDir: './e2e',
  // As in `packages/vue/playwright.config.ts`: the suite has to pass on a machine that is busy
  // with other work, so a test, an assertion, an action and a page load each get the time a
  // browser under load needs, and nothing is retried.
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
  // The pages are documents built from the components. What differs between engines is checked on
  // the components themselves, in three of them.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm run render && pnpm run generate && node e2e/serve.ts',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}`,
    // Never whatever already answers on the port: the tests run against this checkout's site.
    reuseExistingServer: false,
    // Long enough to build every stored run on a machine that is busy with other work.
    timeout: 1_800_000,
  },
})
