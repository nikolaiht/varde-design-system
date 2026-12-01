import { createRequire } from 'node:module'
import { playwright } from '@vitest/browser-playwright'
import { configDefaults, defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

const require = createRequire(import.meta.url)

// The component tests run in a real browser. A simulated DOM does not compute styles, lay out,
// move focus or measure contrast the way a browser does, and those are the things they assert.
// The package tests are the exception: they read the built `dist/`, pack the tarball and run the
// package's scripts, which is work for Node, so they are a project of their own.
const PACKAGE_TESTS = ['test/package.test.ts', 'test/scripts.test.ts']

export default defineConfig((env) =>
  mergeConfig(
    viteConfig(env),
    defineConfig({
      optimizeDeps: {
        // Named here so Vite bundles them before the first test. A dependency it finds in the
        // middle of a run makes it reload the page under the tests.
        include: ['axe-core', 'vue', 'vue/server-renderer'],
        rolldownOptions: {
          plugins: [
            {
              // @vue/test-utils compiles the template strings a test passes: a `template` option,
              // or a slot given as a string. Vitest bundles the CommonJS build of
              // @vue/compiler-core for it. Left alone, the bundle pairs that with the browser build
              // of @vue/compiler-dom, which passes the core an option only its browser build takes,
              // and the core warns on every compile. Resolving the DOM compiler the way Node does
              // gives the pair from one build.
              name: 'varde:compiler-dom-commonjs',
              resolveId: {
                filter: { id: /^@vue\/compiler-dom$/ },
                handler: (source, importer) => require.resolve(source, { paths: importer ? [importer] : undefined }),
              },
            },
          ],
        },
      },
      test: {
        // The suite has to pass on a machine that is busy with other work. Every test file is a
        // page in the one browser, and with several open at once on a loaded machine a pointer
        // click has waited out the test's whole time with no assertion failing. So one file runs
        // at a time, and a test, a hook and a retrying assertion each get the time a browser under
        // load needs. A test that would pass still finishes as soon as it can. Nothing is retried:
        // a retry would pass a test whose assertion fails some of the time.
        fileParallelism: false,
        testTimeout: 60_000,
        hookTimeout: 60_000,
        expect: { poll: { timeout: 10_000 } },
        retry: 0,
        // Each project takes everything above from this file.
        projects: [
          {
            test: {
              name: 'browser',
              include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
              exclude: [...configDefaults.exclude, ...PACKAGE_TESTS],
              setupFiles: ['test/setup.ts'],
              browser: {
                enabled: true,
                headless: true,
                provider: playwright(),
                instances: [{ browser: 'chromium' }],
                // A failed assertion says what is wrong. Screenshots would be written beside the tests.
                screenshotFailures: false,
              },
            },
          },
          {
            test: {
              name: 'package',
              environment: 'node',
              include: PACKAGE_TESTS,
            },
          },
        ],
      },
    }),
  ),
)
