import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Reading the components loads a TypeScript project, once for each build of a registry. On a
    // machine that is busy with other work that takes longer than the five seconds a test gets
    // by default. A test that would pass still finishes as soon as it can.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
})
