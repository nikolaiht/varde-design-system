import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { expect, test } from 'vitest'

const run = promisify(execFile)
const script = fileURLToPath(new URL('../scripts/build.ts', import.meta.url))

// The script is run into a directory of its own, not into `dist/`, which other tests are reading.
test('with `--clean`, the build script empties its output directory first, so a file from an earlier build is not shipped', async () => {
  const out = await mkdtemp(join(tmpdir(), 'vd-tokens-script-'))
  try {
    await mkdir(join(out, 'fonts'))
    await writeFile(join(out, 'removed-module.js'), '')
    await writeFile(join(out, 'fonts', 'removed-font.woff2'), '')
    await run(process.execPath, [script, '--clean', out])
    const files = await readdir(out, { recursive: true })
    expect(files).toContain('tokens.css')
    expect(files).toContain('tokens.json')
    expect(files).toContain('base.css')
    expect(files).toContain(join('fonts', 'LICENSE'))
    expect(files).not.toContain('removed-module.js')
    expect(files).not.toContain(join('fonts', 'removed-font.woff2'))
  } finally {
    await rm(out, { recursive: true, force: true })
  }
})

// What `pnpm run build` and then `pnpm run tokens` do to `dist/`, done to a directory of its own:
// `index.js` stands for the TypeScript that `build` compiles after its token step.
test('without `--clean`, the build script leaves the compiled TypeScript of an earlier build in place', async () => {
  const out = await mkdtemp(join(tmpdir(), 'vd-tokens-script-'))
  try {
    await run(process.execPath, [script, '--clean', out])
    await writeFile(join(out, 'index.js'), '')
    await run(process.execPath, [script, out])
    const files = await readdir(out, { recursive: true })
    expect(files).toContain('index.js')
    expect(files).toContain('tokens.css')
    expect(files).toContain('base.css')
  } finally {
    await rm(out, { recursive: true, force: true })
  }
})

test('`build` is the one script that empties `dist/`: `tokens` runs the build script without `--clean`', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as { scripts: Record<string, string> }
  expect(manifest.scripts.tokens).toBe('node scripts/build.ts')
  expect(manifest.scripts.build).toBe('node scripts/build.ts --clean && tsc --project tsconfig.build.json')
  const cleaning = Object.entries(manifest.scripts).filter(([, script]) => script.includes('--clean')).map(([name]) => name)
  expect(cleaning).toEqual(['build'])
})

// Nothing in the repository imports `@varde/tokens/build`. The token build is run by this
// package's own script, from the source.
test('the package exports the token list, the stylesheets and the token file, and not its build', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as { exports: Record<string, unknown> }
  expect(Object.keys(manifest.exports)).toEqual(['.', './tokens.css', './tokens.json', './base.css'])
})

// So an application that installs the package needs nothing of what builds it: Style Dictionary
// is a development dependency, and the module that uses it is not compiled into `dist/`.
test('what builds the tokens is not asked of the application and is not published', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as Record<string, Record<string, string> | undefined>
  expect(manifest.peerDependencies).toBeUndefined()
  expect(manifest.peerDependenciesMeta).toBeUndefined()
  expect(manifest.dependencies).toBeUndefined()
  expect(manifest.devDependencies).toHaveProperty('style-dictionary')
  const build = JSON.parse(await readFile(new URL('../tsconfig.build.json', import.meta.url), 'utf8')) as { exclude?: string[] }
  expect(build.exclude).toEqual(['src/build.ts'])
  // The entry is what an application imports. Nothing it reaches is the build.
  for (const module of ['index.ts', 'pairings.ts', 'contrast.ts', 'types.ts'])
    expect(await readFile(new URL(`../src/${module}`, import.meta.url), 'utf8'), module).not.toMatch(/['"]\.\/build(?:\.ts)?['"]|style-dictionary/)
})
