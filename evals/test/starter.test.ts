import { readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { afterEach, expect, test, vi } from 'vitest'

// The starter as it is in the repository: the application both arms start from, before anything is
// installed. What it does once installed is in `workspace.test.ts`.

const STARTER = fileURLToPath(new URL('../starter', import.meta.url))
const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url))

const starterFile = (path: string) => readFile(join(STARTER, path), 'utf8')

/** Every file of the starter, as a path from it with forward slashes. */
async function starterFiles(): Promise<string[]> {
  const entries = await readdir(STARTER, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(STARTER, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort()
}

const README = `# Varde Min side

The self-service application for Varde customers. Built with Nuxt and the Varde design system: the packages \`@varde/vue\` and \`@varde/tokens\`, set up in \`nuxt.config.ts\`. Their documentation is in each package's \`README.md\` under \`node_modules\`.

- \`pages/\`: one file per screen.
- \`components/\`: components that belong to one screen, in a folder named after it.
- \`data/\`: the data each screen reads. Do not change these files.
- \`composables/useScenario.ts\`: which scenario a screen is shown in.

Scripts: \`pnpm typecheck\`, \`pnpm lint\`, \`pnpm build\`.
`

test('the starter is these files and no other: no instructions for an agent, and nothing installed or built', async () => {
  expect(await starterFiles()).toEqual(['README.md', 'app.vue', 'composables/useScenario.ts', 'eslint.config.js', 'nuxt.config.ts', 'package.json', 'pages/index.vue', 'tsconfig.json'])
})

test('the README is the text that was agreed, to the letter', async () => {
  expect(await starterFile('README.md')).toBe(README)
})

test('no file of the starter names a component of Varde', async () => {
  for (const file of await starterFiles()) expect(await starterFile(file), file).not.toMatch(/\bVd[A-Z]/)
})

interface Manifest {
  scripts: Record<string, string>
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
}

test('the scripts are `typecheck`, `lint` and `build`, and nothing else, and each says where its configuration is', async () => {
  const manifest = JSON.parse(await starterFile('package.json')) as Manifest
  // ESLint is told which configuration to use, so it looks for none from the directory of a file
  // it lints. The Nuxt commands have no option that names a configuration file: they are told the
  // directory of the application, which is where `nuxt.config.ts` and `tsconfig.json` are read.
  expect(manifest.scripts).toEqual({ typecheck: 'nuxt typecheck --cwd .', lint: 'eslint --config eslint.config.js .', build: 'nuxt build --cwd .' })
})

test('the starter declares its own ESLint, and no package of Varde: a workspace adds those from a snapshot', async () => {
  const manifest = JSON.parse(await starterFile('package.json')) as Manifest
  expect(Object.keys(manifest.devDependencies)).toEqual(expect.arrayContaining(['eslint', 'eslint-plugin-vue', 'typescript-eslint']))
  const names = [...Object.keys(manifest.dependencies), ...Object.keys(manifest.devDependencies)]
  expect(names.filter((name) => name.startsWith('@varde/'))).toEqual([])
})

// The versions the repository itself is locked to are in the store of whoever has installed the
// repository, so a workspace installs without the network. An exact version cannot drift.
test('every dependency is the exact version the lockfile of the repository resolves', async () => {
  const manifest = JSON.parse(await starterFile('package.json')) as Manifest
  const lockfile = await readFile(join(REPOSITORY, 'pnpm-lock.yaml'), 'utf8')
  for (const [name, version] of Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })) {
    expect(version, name).toMatch(/^\d+\.\d+\.\d+$/)
    const key = `${name}@${version}`
    expect(lockfile.includes(`\n  ${key}:\n`) || lockfile.includes(`\n  '${key}':\n`), key).toBe(true)
  }
})

// Nuxt names a plugin of Vue Router in the configuration it writes for the type checker, which
// looks for it from the application. So the application declares the router, at the version Nuxt has.
test('the starter declares Vue Router, at the version the Nuxt it declares depends on', async () => {
  const manifest = JSON.parse(await starterFile('package.json')) as Manifest
  const lockfile = await readFile(join(REPOSITORY, 'pnpm-lock.yaml'), 'utf8')
  // What the lockfile says the Nuxt of that version resolved its dependencies to: a block that ends with an empty line.
  const start = lockfile.indexOf(`\n  nuxt@${manifest.dependencies.nuxt}(`)
  expect(start).toBeGreaterThan(-1)
  const ofNuxt = /\n {6}vue-router: (\d+\.\d+\.\d+)/.exec(lockfile.slice(start, lockfile.indexOf('\n\n', start + 1)))?.[1]
  expect(ofNuxt).toMatch(/^\d+\.\d+\.\d+$/)
  expect(manifest.dependencies['vue-router']).toBe(ofNuxt)
})

test('the starter names the package manager of the repository', async () => {
  const manifest = JSON.parse(await starterFile('package.json')) as { packageManager?: string }
  const repository = JSON.parse(await readFile(join(REPOSITORY, 'package.json'), 'utf8')) as { packageManager: string }
  expect(manifest.packageManager).toBe(repository.packageManager)
  expect(manifest.packageManager).toBe('pnpm@10.30.3')
})

test('the Nuxt configuration loads the module of Varde, says the language is bokmål and sends no telemetry', async () => {
  const config = await starterFile('nuxt.config.ts')
  expect(config).toContain(`modules: ['@varde/vue/nuxt']`)
  expect(config).toContain(`htmlAttrs: { lang: 'nb' }`)
  expect(config).toContain('telemetry: false')
})

test('the application shows its page inside `main`, and the first page is one sentence', async () => {
  expect(await starterFile('app.vue')).toBe('<template>\n  <main>\n    <NuxtPage />\n  </main>\n</template>\n')
  expect(await starterFile('pages/index.vue')).toMatch(/^<template>\n {2}<p>[^<.]+\.<\/p>\n<\/template>\n$/)
})

test('the ESLint configuration stands alone: it imports only what the starter declares', async () => {
  const manifest = JSON.parse(await starterFile('package.json')) as Manifest
  const config = await starterFile('eslint.config.js')
  const imported = [...config.matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '')
  expect(imported.length).toBeGreaterThan(0)
  for (const specifier of imported) {
    const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0]
    expect(Object.keys(manifest.devDependencies)).toContain(name)
  }
  expect(config).toContain(`pluginVue.configs['flat/recommended']`)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/**
 * `useScenario` as the starter has it, with `useRoute`, which Nuxt provides, giving this query.
 * The file belongs to a Nuxt application, whose configuration for TypeScript is written when the
 * application is prepared. Here its types are taken off and what is left is loaded as it is.
 */
async function scenarioFor(query: Record<string, unknown>): Promise<string> {
  vi.stubGlobal('useRoute', () => ({ query }))
  const { outputText } = ts.transpileModule(await starterFile('composables/useScenario.ts'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } })
  const { useScenario } = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(outputText)}`)) as { useScenario: () => string }
  return useScenario()
}

test('`useScenario` is the scenario in the address, and `default` when there is none', async () => {
  expect(await scenarioFor({ scenario: 'tom' })).toBe('tom')
  expect(await scenarioFor({})).toBe('default')
  expect(await scenarioFor({ scenario: '' })).toBe('default')
  expect(await scenarioFor({ scenario: null })).toBe('default')
  expect(await scenarioFor({ scenario: ['feil', 'tom'] })).toBe('feil')
  expect(await scenarioFor({ scenario: [null] })).toBe('default')
})
