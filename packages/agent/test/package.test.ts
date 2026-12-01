import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'

const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as Record<string, unknown>

test('the package is an ES module that ships its build and its README', () => {
  expect(manifest.name).toBe('@varde/agent')
  expect(manifest.type).toBe('module')
  expect(manifest.files).toEqual(['dist', 'README.md'])
})

test('the `varde` command is the compiled CLI', () => {
  expect(manifest.bin).toEqual({ varde: './dist/cli.js' })
})

// A package of the workspace that is a dependency is packed as a version range, which is looked for
// in the registry when the tarball is installed. As a peer it is what the application has installed.
test('the components and the tokens are provided by the application, and the tokens are installed for the tests of the package', () => {
  expect(manifest.peerDependencies).toMatchObject({ '@varde/vue': 'workspace:^', '@varde/tokens': 'workspace:^' })
  expect(manifest.devDependencies).toMatchObject({ '@varde/tokens': 'workspace:^' })
  expect(Object.keys(manifest.dependencies as object).filter((name) => name.startsWith('@varde/'))).toEqual([])
})

// `@typescript-eslint/parser` reads the script of a component with the application's TypeScript,
// which it asks for as a peer. So the package asks for it too, and has it for its own tests.
test('TypeScript is provided by the application, and is installed for the tests of the package', () => {
  expect(manifest.peerDependencies).toEqual({ '@varde/tokens': 'workspace:^', '@varde/vue': 'workspace:^', typescript: '>=5' })
  expect(manifest.devDependencies).toMatchObject({ typescript: '~6.0.3' })
  expect(Object.keys(manifest.dependencies as object)).not.toContain('typescript')
})

test('what the registry is built with is not a dependency of the package', () => {
  expect(Object.keys(manifest.dependencies as object)).not.toEqual(
    expect.arrayContaining(['typescript', 'vue', 'vue-component-meta', 'vue-tsc']),
  )
  expect(Object.keys(manifest.devDependencies as object)).toEqual(
    expect.arrayContaining(['typescript', 'vue', 'vue-component-meta', 'vue-tsc']),
  )
})

// The guardrails run in the application's project, on its files, so what they parse a `.vue` file
// and its styles with is installed with the package. So is the SDK the MCP server is built on.
test('what the guardrails check a file with, and what the MCP server speaks with, is a dependency of the package', () => {
  expect(Object.keys(manifest.dependencies as object).sort()).toEqual([
    '@modelcontextprotocol/sdk',
    '@typescript-eslint/parser',
    'eslint',
    'postcss',
    'postcss-scss',
    'postcss-value-parser',
    'vue-eslint-parser',
    'zod',
  ])
})

test('the registry and its schema are exported as files', () => {
  expect(manifest.exports).toMatchObject({
    './registry.json': './dist/registry.json',
    './registry.schema.json': './dist/registry.schema.json',
  })
  expect((manifest.scripts as Record<string, string>).build).toBe(
    'tsc --project tsconfig.build.json && node scripts/mark-executable.ts && node scripts/build-registry.ts',
  )
})

test('the guardrails are exported as an ESLint plugin, beside the entry of the package', () => {
  expect(manifest.exports).toMatchObject({
    '.': { types: './dist/index.d.ts', default: './dist/index.js' },
    './eslint': { types: './dist/eslint.d.ts', default: './dist/eslint.js' },
  })
})

// `vue-component-meta` reads a component with the language tools `vue-tsc` checks it with. They
// are released together under one version, and a registry read with another version than the
// components are checked with could describe a component the type check does not see.
test('the components are read with the version of the language tools they are checked with', async () => {
  const versionOf = async (manifestPath: string) =>
    (JSON.parse(await readFile(new URL(manifestPath, import.meta.url), 'utf8')) as { version: string }).version
  const checkedWith = await versionOf('../../vue/node_modules/vue-tsc/package.json')
  expect(await versionOf('../node_modules/vue-component-meta/package.json')).toBe(checkedWith)
  expect(await versionOf('../node_modules/vue-tsc/package.json')).toBe(checkedWith)
})

test('the package has the scripts the root runs in every package, and none of them builds another package', () => {
  const scripts = manifest.scripts as Record<string, string>
  expect(Object.keys(scripts).sort()).toEqual(['build', 'test', 'typecheck'])
  for (const [name, script] of Object.entries(scripts)) expect(script, name).not.toContain('--filter')
})

// Who checks code from a script of their own does not start an MCP server, so the entry of the
// package does not load the SDK the server is built on. The server is an entry of its own.
test('the MCP server is exported beside the entry of the package, which does not load the SDK of the server', async () => {
  expect(manifest.exports).toMatchObject({ './mcp': { types: './dist/mcp/server.d.ts', default: './dist/mcp/server.js' } })
  const dist = new URL('../dist/', import.meta.url)
  /** Every module of the package that the module loads when it is loaded, and what it loads from other packages. */
  const loaded = async (entry: string) => {
    const modules = new Set<string>()
    const packages = new Set<string>()
    const read = async (module: URL) => {
      if (modules.has(module.href)) return
      modules.add(module.href)
      const text = await readFile(module, 'utf8')
      // What is imported when the module is: `import … from '…'`, `export … from '…'` and `import '…'`, not `import('…')`.
      for (const [, from] of text.matchAll(/^(?:import|export)\s(?:[^'"]*?\sfrom\s)?['"]([^'"]+)['"]/gm)) {
        if (from === undefined) continue
        if (from.startsWith('.')) await read(new URL(from, module))
        else packages.add(from)
      }
    }
    await read(new URL(entry, dist))
    return { modules: [...modules].map((href) => href.slice(dist.href.length)), packages: [...packages] }
  }
  const index = await loaded('index.js')
  expect(index.modules).toContain('guardrails/check.js')
  expect(index.modules).not.toContain('mcp/server.js')
  expect(index.packages.filter((name) => name.startsWith('@modelcontextprotocol/'))).toEqual([])
  expect(Object.keys(await import('../src/index.ts'))).not.toContain('createVardeServer')
  const server = await loaded('mcp/server.js')
  expect(server.packages).toContain('@modelcontextprotocol/sdk/server/mcp.js')
  expect(Object.keys(await import('../src/mcp/server.ts'))).toEqual(['createVardeServer'])
})
