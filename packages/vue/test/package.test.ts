import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { tokens } from '@varde/tokens'
import { expect, test } from 'vitest'

// What these tests look at is the package as it is published: the files of `dist/`, the README
// and the tarball. They run in Node and not in the browser, after the build: the root's `test`
// script builds every package first.

const PACKAGE_DIRECTORY = fileURLToPath(new URL('..', import.meta.url))

const names = [
  'VdAlert',
  'VdButton',
  'VdCard',
  'VdDialog',
  'VdHeading',
  'VdMeter',
  'VdRadioGroup',
  'VdStack',
  'VdSwitch',
  'VdText',
  'VdTextField',
]

function readPackageFile(path: string): Promise<string> {
  return readFile(join(PACKAGE_DIRECTORY, path), 'utf8')
}

const run = promisify(execFile)

/**
 * The path of every file in the tarball `pnpm pack` writes, relative to the package. They are
 * read from the tarball itself: the file list `pnpm pack --json` prints leaves out the licence,
 * which pnpm copies in from the workspace root.
 */
async function packedFileList(): Promise<string[]> {
  const destination = await mkdtemp(join(tmpdir(), 'varde-vue-pack-'))
  try {
    const packed = await run('pnpm', ['pack', '--json', '--pack-destination', destination], { cwd: PACKAGE_DIRECTORY })
    const { filename } = JSON.parse(packed.stdout) as { filename: string }
    const listed = await run('tar', ['-tzf', filename])
    return listed.stdout
      .split('\n')
      .filter((path) => path !== '')
      .map((path) => path.replace(/^package\//, ''))
  } finally {
    await rm(destination, { recursive: true, force: true })
  }
}

test('the built entry exports every component', async () => {
  const mod: Record<string, unknown> = await import('../dist/index.js')
  for (const n of names) expect(mod[n], n).toBeDefined()
})

test('the built Nuxt module is named for the package and configured under `varde`', async () => {
  const { default: module } = await import('../dist/nuxt.js')
  expect(await module.getMeta?.()).toMatchObject({ name: '@varde/vue', configKey: 'varde' })
})

test('the package has type declarations for both entries', async () => {
  const index = await readPackageFile('dist/index.d.ts')
  for (const n of names) {
    expect(index, n).toContain(`default as ${n} `)
    expect(index, n).toContain(`${n}Props`)
  }
  expect(await readPackageFile('dist/nuxt.d.ts')).toContain('export default')
})

// What a tool that documents the components reads from the package: the slots, each with a
// line that says what it is for, in one form, and what a prop is when it is left out.
test('the declarations name every slot with a description, in one form', async () => {
  const slots: Record<string, string[]> = {
    VdAlert: ['default', 'actions'],
    VdButton: ['default'],
    VdCard: ['default', 'footer'],
    VdDialog: ['default', 'actions'],
    VdHeading: ['default'],
    VdStack: ['default'],
    VdText: ['default'],
  }
  for (const [name, expected] of Object.entries(slots)) {
    const declaration = await readPackageFile(`dist/components/${name}/${name}.vue.d.ts`)
    const described = [...declaration.matchAll(/\*\/\s*\n\s*(\w+)\?\(\): unknown;/g)].map((match) => match[1])
    expect(described, name).toEqual(expected)
  }
})

test('every prop of VdStack says what it is when it is left out', async () => {
  const declaration = await readPackageFile('dist/components/VdStack/VdStack.vue.d.ts')
  const props = declaration.slice(declaration.indexOf('export interface VdStackProps'), declaration.indexOf('\n}'))
  expect(props.match(/\w+\?: /g)).toHaveLength(6)
  expect(props.match(/ Default: `[^`]+`\. \*\//g)).toHaveLength(6)
})

// A meta file, `VdButton.meta.ts`, is written beside its component and is read from there by the
// build of `@varde/agent`. Neither it nor `internal/meta.ts`, the type it is written to, is built.
test('the build has nothing of the meta files', async () => {
  const built = await readdir(join(PACKAGE_DIRECTORY, 'dist'), { recursive: true })
  expect(built).toContain('index.d.ts')
  expect(built.filter((path) => path.includes('.meta.') || /(^|[\\/])meta\.d\.ts$/.test(path))).toEqual([])
})

test('no declaration imports a stylesheet', async () => {
  const declarations = (await readdir(join(PACKAGE_DIRECTORY, 'dist'), { recursive: true })).filter((path) =>
    path.endsWith('.d.ts'),
  )
  expect(declarations).toContain('index.d.ts')
  for (const path of declarations) expect(await readPackageFile(join('dist', path)), path).not.toContain('.css')
})

test('the built entry imports nothing but vue, and no stylesheet', async () => {
  const js = await readPackageFile('dist/index.js')
  const imported = [...js.matchAll(/^import\s(?:[^'"]*\sfrom\s*)?['"]([^'"]+)['"]/gm)].map((match) => match[1])
  expect(imported).toEqual(['vue'])
  expect(js).not.toContain('.css')
})

test('the manifest names what the application provides and marks stylesheets as side effects', async () => {
  const manifest = JSON.parse(await readPackageFile('package.json')) as Record<string, unknown>
  expect(manifest.sideEffects).toEqual(['**/*.css'])
  expect(manifest.dependencies).toBeUndefined()
  expect(Object.keys(manifest.peerDependencies as object).sort()).toEqual([
    '@nuxt/kit',
    '@nuxt/schema',
    '@varde/tokens',
    'vue',
  ])
  expect(manifest.peerDependencies).toMatchObject({ vue: '^3.5.0' })
  expect(manifest.peerDependenciesMeta).toEqual({
    '@nuxt/kit': { optional: true },
    '@nuxt/schema': { optional: true },
  })
})

test('the packed tarball has only dist, the README and the licence', async () => {
  const files = await packedFileList()
  expect(files).toContain('dist/index.js')
  expect(files).toContain('dist/index.d.ts')
  expect(files).toContain('dist/nuxt.js')
  expect(files).toContain('dist/nuxt.d.ts')
  expect(files).toContain('dist/style.css')
  const others = files.filter((f) => !f.startsWith('dist/')).sort()
  expect(others).toEqual(['LICENSE', 'README.md', 'package.json'])
  expect(files.some((f) => f.includes('examples') || f.includes('.test.') || f.includes('.meta.'))).toBe(false)
})

test('the compiled stylesheet has no hard-coded colours', async () => {
  const css = await readPackageFile('dist/style.css')
  expect(css.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\(/gi) ?? []).toEqual([])
})

test('the compiled stylesheet has the shared styles and the styles of every component', async () => {
  const css = await readPackageFile('dist/style.css')
  expect(css).toContain('.vd-visually-hidden')
  expect(css).toContain('.vd-focusable:focus-visible')
  for (const n of names) {
    const root = n.replace(/(?<!^)[A-Z]/g, (letter) => `-${letter}`).toLowerCase()
    // A rule for the component's own block: its root class, or an element (`__`) or a modifier
    // (`--`) of it. `.vd-text` is not found in `.vd-text-field`. A root with no rule of its own,
    // like the alert's, is found by its elements.
    expect(css, n).toMatch(new RegExp(`\\.${root}(?:__|--|(?![\\w-]))`))
  }
})

test('the README names every component and states the principle', async () => {
  const readme = await readPackageFile('README.md')
  for (const n of names) expect(readme).toContain(n)
  expect(readme).toContain(
    'Build screens from Varde components and tokens. Do not use a raw HTML element where a Varde component exists, and do not hard-code colours, spacing or type sizes: use the `--vd-` custom properties.',
  )
})

test('the form in the README turns the browser\'s own validation off', async () => {
  const readme = await readPackageFile('README.md')
  expect(readme).toMatch(/<form\s[^>]*\bnovalidate\b/)
  expect(readme).toContain('`novalidate`')
})

test('no semantic token is left unused', async () => {
  const css =
    (await readPackageFile('dist/style.css')) +
    (await readFile(fileURLToPath(import.meta.resolve('@varde/tokens/base.css')), 'utf8'))
  const unused = tokens.filter((t) => !css.includes(`var(${t.cssVar})`)).map((t) => t.name)
  expect(unused).toEqual([])
})
