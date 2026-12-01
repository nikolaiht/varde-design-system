import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

// The scripts of the package, which run in Node and not in the browser.

const RUN_ALL = fileURLToPath(new URL('../scripts/run-all.ts', import.meta.url))

/** Runs `scripts/run-all.ts` with the commands given, and resolves with how it ended and what was printed. */
function runAll(...commands: string[]): Promise<{ code: number; output: string }> {
  return new Promise((resolve) => {
    execFile(process.execPath, [RUN_ALL, ...commands], (error, stdout) => {
      resolve({ code: error ? Number(error.code) : 0, output: stdout })
    })
  })
}

test('run-all runs every command, the ones after a failure too, and fails when any of them failed', async () => {
  const { code, output } = await runAll('node this-file-does-not-exist.js', 'node --version')
  // The second command ran: its output is there.
  expect(output).toContain(process.version)
  expect(code).not.toBe(0)
})

test('run-all succeeds when every command does', async () => {
  const { code, output } = await runAll('node --version', 'node --version')
  expect(output.split(process.version)).toHaveLength(3)
  expect(code).toBe(0)
})

test('run-all fails when the last command is the one that failed', async () => {
  const { code } = await runAll('node --version', 'node this-file-does-not-exist.js')
  expect(code).not.toBe(0)
})

test('the end-to-end scripts are the one place the suites are started from: the Makefile calls them', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as { scripts: Record<string, string> }
  const makefile = await readFile(new URL('../../../Makefile', import.meta.url), 'utf8')
  expect(makefile).toContain('pnpm --filter @varde/vue run test:e2e:gallery')
  expect(makefile).toContain('pnpm --filter @varde/vue run test:e2e:nuxt')
  expect(makefile).not.toContain('playwright test')
  // Nothing here needs a POSIX shell: no braces, no `$?`, no `[`. And it builds nothing: the
  // suites read the built packages, tokens included, which this package's own build does not
  // build. The root's `pnpm build` does, and the Makefile's targets run it first.
  expect(manifest.scripts['test:e2e']).toBe('node scripts/run-all.ts "pnpm run test:e2e:gallery" "pnpm run test:e2e:nuxt"')
  expect(makefile).toMatch(/^e2e-gallery: build$/m)
  expect(makefile).toMatch(/^e2e-nuxt: build$/m)
})

type Manifest = { scripts: Record<string, string> }

async function readManifest(path: string): Promise<Manifest> {
  return JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8')) as Manifest
}

// A package script that built another package would run beside that package's own script when
// the root runs every package's script, and the two would write the same `dist/` at once.
test('no package script reaches into another package: the root scripts build everything first', async () => {
  for (const path of ['../package.json', '../../tokens/package.json', './fixtures/nuxt-app/package.json']) {
    const { scripts } = await readManifest(path)
    for (const [name, script] of Object.entries(scripts)) expect(script, `${path} ${name}`).not.toContain('--filter')
  }
  const root = await readManifest('../../../package.json')
  expect(root.scripts.build).toBe('pnpm --recursive run build')
  expect(root.scripts.test).toBe('pnpm build && pnpm --recursive run test')
  expect(root.scripts.typecheck).toBe('pnpm build && pnpm --recursive run typecheck')
})

// The gallery reads the built tokens, so it is started from the root, which builds them first.
test('the gallery is started from the root, after the token build', async () => {
  const root = await readManifest('../../../package.json')
  const { scripts } = await readManifest('../package.json')
  expect(root.scripts.gallery).toBe('pnpm --filter @varde/tokens run build && pnpm --filter @varde/vue run gallery')
  expect(scripts.gallery).toBe('vite --mode gallery')
})
