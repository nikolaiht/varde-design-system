import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // A test here packs the packages, installs them and builds a Nuxt application, on a machine
    // that may be busy with other work. A test that would pass still finishes as soon as it can.
    testTimeout: 600_000,
    hookTimeout: 1_200_000,
    // One install at a time: the test files run one after the other.
    fileParallelism: false,
  },
})
