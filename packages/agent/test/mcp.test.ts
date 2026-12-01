import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { afterAll, beforeAll, expect, test } from 'vitest'
import type { CheckResult } from '../src/guardrails/check.ts'
import { createVardeServer } from '../src/mcp/server.ts'
import { loadRegistry } from '../src/registry/load.ts'
import type { Registry } from '../src/registry/schema.ts'
import { loadTokens } from '../src/tokens/tokens.ts'

// The MCP server, asked by the SDK's client over a transport in memory. `check_code` reads the
// registry the build of this package wrote, so the package is built before these tests run.

const registry = loadRegistry()
const tokens = loadTokens()

const CLEAN = '<template>\n  <VdButton>Betal faktura</VdButton>\n</template>\n'
const BAD = '<template>\n  <button>Betal faktura</button>\n</template>\n'

const DESCRIPTIONS = {
  list_components:
    'List every Varde component with a one-line purpose. Call this first when building a screen, to see what exists before writing any markup.',
  get_component:
    'Get everything about one Varde component: props, v-model bindings, events, slots, when to use it and when not to, what the caller must do for accessibility, and complete examples. Call this before using a component.',
  search_tokens:
    'Find design tokens by purpose ("subtle text", "card background") or by value ("16px", "#1f6f54"). Returns the CSS custom property to use. Call this before writing any colour, spacing, radius or type value in a style.',
  check_code:
    'Check a .vue file or a snippet against the Varde guardrails. Returns findings, each with what was found, why it matters, what to use instead and where to read more. Call this before finishing, and again after fixing.',
}

let root: string
const clients: Client[] = []

/** A directory of its own under the temporary directory, with the given files in it. */
async function application(files: Record<string, string> = {}): Promise<string> {
  const cwd = await mkdtemp(join(root, 'application-'))
  for (const [file, text] of Object.entries(files)) {
    await mkdir(dirname(join(cwd, file)), { recursive: true })
    await writeFile(join(cwd, file), text)
  }
  return cwd
}

/** A client connected to a server for the application in `cwd`. */
async function connect(cwd: string, data: { registry?: Registry; tokens?: typeof tokens } = {}): Promise<Client> {
  const server = createVardeServer({ registry, tokens, ...data, cwd, version: '1.2.3' })
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'test', version: '0.0.0' })
  await Promise.all([server.connect(serverSide), client.connect(clientSide)])
  clients.push(client)
  return client
}

interface Called {
  isError: boolean
  /** The text of the one content block. */
  text: string
  structuredContent: unknown
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}): Promise<Called> {
  const result = await client.callTool({ name, arguments: args })
  const content = result.content as { type: string; text: string }[]
  expect(content).toHaveLength(1)
  expect(content[0]?.type).toBe('text')
  return { isError: result.isError === true, text: content[0]?.text ?? '', structuredContent: result.structuredContent }
}

/** What a tool answered, after checking that the text is the structured content as JSON. */
async function answer<Answer>(client: Client, name: string, args: Record<string, unknown> = {}): Promise<Answer> {
  const { isError, text, structuredContent } = await call(client, name, args)
  expect(isError, text).toBe(false)
  expect(structuredContent).toBeDefined()
  expect(JSON.parse(text)).toEqual(structuredContent)
  return structuredContent as Answer
}

/** The text of the tool error a call ends in. */
async function refusal(client: Client, name: string, args: Record<string, unknown>): Promise<string> {
  const { isError, text, structuredContent } = await call(client, name, args)
  expect(isError, text).toBe(true)
  expect(structuredContent).toBeUndefined()
  return text
}

let client: Client
let cwd: string

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-agent-mcp-'))
  cwd = await application({ 'app.vue': CLEAN, 'pages/index.vue': BAD })
  client = await connect(cwd)
})

afterAll(async () => {
  for (const each of clients) await each.close()
  await rm(root, { recursive: true, force: true })
})

test('the server says what it is', () => {
  expect(client.getServerVersion()).toMatchObject({ name: 'varde', version: '1.2.3' })
})

test('the tools are the four, each with its description, a title and the shape of what it takes and gives', async () => {
  const { tools } = await client.listTools()
  expect(Object.fromEntries(tools.map((tool) => [tool.name, tool.description]))).toEqual(DESCRIPTIONS)
  for (const tool of tools) {
    expect(tool.title, tool.name).toMatch(/\S/)
    expect(tool.outputSchema, tool.name).toMatchObject({ type: 'object' })
  }
  const inputs = Object.fromEntries(tools.map((tool) => [tool.name, tool.inputSchema]))
  expect(Object.keys(inputs.list_components?.properties ?? {})).toEqual([])
  expect(inputs.get_component).toMatchObject({ properties: { name: { type: 'string' } }, required: ['name'] })
  expect(Object.keys(inputs.search_tokens?.properties ?? {})).toEqual(['query', 'type', 'limit'])
  expect(inputs.search_tokens?.required).toEqual(['query'])
  expect(Object.keys(inputs.check_code?.properties ?? {})).toEqual(['path', 'code'])
  expect(inputs.check_code?.required ?? []).toEqual([])
})

test('every parameter of a tool says what it is', async () => {
  const { tools } = await client.listTools()
  const described = Object.fromEntries(
    tools.flatMap((tool) =>
      Object.entries(tool.inputSchema.properties ?? {}).map(([name, schema]) => [`${tool.name}.${name}`, (schema as { description?: string }).description]),
    ),
  )
  expect(Object.keys(described)).toEqual(['get_component.name', 'search_tokens.query', 'search_tokens.type', 'search_tokens.limit', 'check_code.path', 'check_code.code'])
  for (const [parameter, description] of Object.entries(described)) expect(description, parameter).toMatch(/^[A-Z].*\.$/s)
  expect(described['get_component.name']).toContain('`list_components`')
  expect(described['search_tokens.query']).toMatch(/"subtle text".*"16px"/)
  expect(described['search_tokens.limit']).toContain('8')
  expect(described['check_code.path']).toMatch(/relative to the project root/)
  expect(described['check_code.path']).toMatch(/`\.vue` file or a directory/)
  expect(described['check_code.code']).toMatch(/whole `\.vue` file or a template fragment/)
  for (const parameter of ['check_code.path', 'check_code.code']) expect(described[parameter], parameter).toContain('Give exactly one of `path` and `code`.')
})

test('`list_components` gives every component with its purpose', async () => {
  const listed = await answer(client, 'list_components')
  expect(listed).toEqual({ components: registry.components.map(({ name, purpose }) => ({ name, purpose })) })
})

test('`get_component` gives the registry entry of every component', async () => {
  expect(registry.components.length).toBeGreaterThan(0)
  for (const component of registry.components)
    expect(await answer(client, 'get_component', { name: component.name }), component.name).toEqual(component)
})

test('`get_component` with a name that is not a component is a tool error that names the nearest', async () => {
  const text = await refusal(client, 'get_component', { name: 'VdButon' })
  expect(text).toMatch(/^There is no component called `VdButon`\. The nearest are `VdButton`, `Vd\w+` and `Vd\w+`\.$/)
})

interface Found {
  matchedBy: 'value' | 'text'
  tokens: { name: string; cssVar: string; use: string; type: string; description: string; value: { light: string; dark: string }; exact?: boolean }[]
}

test('`search_tokens` with a length matches by value, the nearest spacing token first', async () => {
  const found = await answer<Found>(client, 'search_tokens', { query: '16px' })
  expect(found.matchedBy).toBe('value')
  expect(found.tokens[0]).toEqual({
    name: 'space-m',
    cssVar: '--vd-space-m',
    use: 'var(--vd-space-m)',
    type: 'dimension',
    description: 'The default gap between sibling elements and the padding of a control.',
    value: { light: '1rem', dark: '1rem' },
    exact: true,
  })
  expect(found.tokens).toHaveLength(8)
  // The three that are 16px, then the ones that are near it.
  expect(found.tokens.map((token) => token.exact)).toEqual([true, true, true, false, false, false, false, false])
})

test('`search_tokens` finds a token of any kind by its value, and says that it is exact', async () => {
  const first = async (query: string) => (await answer<Found>(client, 'search_tokens', { query, limit: 1 })).tokens[0]
  for (const [query, name] of [
    ['1px', 'border-width-default'],
    ['44px', 'size-target-min'],
    ['720px', 'size-content-max'],
    ['#2b7049', 'color-fill-neutral'],
    ['700', 'font-weight-bold'],
    ['1.5', 'line-height-base'],
    ['120ms', 'duration-fast'],
    ['rgba(22, 21, 17, 0.6)', 'color-overlay-backdrop'],
  ] as const)
    expect(await first(query), query).toMatchObject({ name, exact: true })
  expect(await first('15px')).toMatchObject({ name: 'space-m', exact: false })
})

test('`search_tokens` with words matches by text, and `subtle text` gives a text colour first', async () => {
  const found = await answer<Found>(client, 'search_tokens', { query: 'subtle text' })
  expect(found.matchedBy).toBe('text')
  expect(found.tokens[0]).toMatchObject({ name: 'color-text-subtle', use: 'var(--vd-color-text-subtle)', type: 'color' })
  // Only a search by value has a value a token can be exactly.
  for (const token of found.tokens) expect(token).not.toHaveProperty('exact')
  const errors = await answer<Found>(client, 'search_tokens', { query: 'text for errors' })
  expect(errors.tokens[0]?.name).toBe('color-text-danger')
})

test('`search_tokens` takes the type of token and how many to give', async () => {
  const found = await answer<Found>(client, 'search_tokens', { query: 'text', type: 'dimension', limit: 2 })
  expect(found.tokens).toHaveLength(2)
  for (const token of found.tokens) expect(token.type).toBe('dimension')
  expect(await refusal(client, 'search_tokens', { query: 'text', type: 'colour' })).toContain('type')
  expect(await refusal(client, 'search_tokens', { query: 'text', limit: 0 })).toContain('limit')
})

test('`search_tokens` that finds nothing gives no tokens, and is not an error', async () => {
  expect(await answer(client, 'search_tokens', { query: 'zebra' })).toEqual({ matchedBy: 'text', tokens: [] })
})

test('`check_code` checks a file of the application, named from its directory', async () => {
  expect(await answer(client, 'check_code', { path: 'app.vue' })).toEqual({ findings: [], filesChecked: 1 })
  const bad = await answer<CheckResult>(client, 'check_code', { path: 'pages/index.vue' })
  expect(bad.filesChecked).toBe(1)
  expect(bad.findings).toHaveLength(1)
  expect(bad.findings[0]).toMatchObject({
    file: 'pages/index.vue',
    line: 2,
    column: 3,
    rule: 'no-raw-element',
    found: 'Raw `<button>` element.',
    instead: '`VdButton` from `@varde/vue`.',
  })
  expect(await answer(client, 'check_code', { path: join(cwd, 'pages/index.vue') })).toEqual(bad)
})

test('`check_code` checks a snippet, and one without a block as the content of a template', async () => {
  const markup = '<button>Betal faktura</button>\n<p style="padding: 4px">Forfall 14. mars</p>'
  const fragment = await answer<CheckResult>(client, 'check_code', { code: markup })
  expect(fragment.findings.map((finding) => finding.rule)).toEqual(['no-raw-element', 'no-hardcoded-size'])
  expect(fragment.findings[0]).toMatchObject({ file: '<snippet>', line: 1, column: 1 })
  const whole = await answer<CheckResult>(client, 'check_code', { code: `<template>\n${markup}\n</template>` })
  // The same findings, one line further down.
  expect(whole.findings.map((finding) => ({ ...finding, line: finding.line - 1, endLine: finding.endLine - 1 }))).toEqual(fragment.findings)
  expect(whole.filesChecked).toBe(1)
})

test('`check_code` with the path of a directory checks every `.vue` file under it', async () => {
  const pages = await answer<CheckResult>(client, 'check_code', { path: 'pages' })
  expect(pages).toMatchObject({ filesChecked: 1, findings: [{ file: 'pages/index.vue', rule: 'no-raw-element' }] })
  const all = await answer<CheckResult>(client, 'check_code', { path: '.' })
  expect(all).toEqual({ ...pages, filesChecked: 2 })
})

test('`check_code` with the path of a file that is not a `.vue` file is a tool error', async () => {
  const other = await application({ 'main.ts': 'export const a = 1\n', 'pages/index.html': '<button>x</button>', 'notes.vue.md': BAD })
  const inOther = await connect(other)
  for (const path of ['main.ts', 'pages/index.html', 'notes.vue.md', join(other, 'main.ts')])
    expect(await refusal(inOther, 'check_code', { path }), path).toBe(`Cannot check \`${path}\`: only .vue files can be checked.`)
})

test('`check_code` with an empty path is a tool error', async () => {
  expect(await refusal(client, 'check_code', { path: '' })).toBe('`path` is empty. Give the path of a `.vue` file or of a directory, or give `code`.')
  // An empty snippet is a snippet: there is nothing in it to find.
  expect(await answer(client, 'check_code', { code: '' })).toEqual({ findings: [], filesChecked: 1 })
})

// What the file system says is said in a sentence with the path as it was given, and never as the
// error of Node, which names the path on this machine.
test('`check_code` with a path that cannot be looked at says so in a sentence, with the path as it was given', async () => {
  for (const path of ['app.vue/x', 'app.vue/x.vue', 'pages/index.vue/more/deep.vue'])
    expect(await refusal(client, 'check_code', { path }), path).toBe(`Cannot check \`${path}\`: it does not exist.`)
  const nul = await refusal(client, 'check_code', { path: 'app\0.vue' })
  expect(nul).toBe('Cannot check this path: it is not the path of a file.')
  for (const text of [nul, await refusal(client, 'check_code', { path: 'app.vue/x' })]) expect(text).not.toContain(root)
})

test.skipIf(process.getuid?.() === 0)('`check_code` with a path it is not allowed to read says so, without the error of the file system', async () => {
  const locked = await application({ 'locked/a.vue': BAD, 'secret.vue': BAD, 'app.vue': CLEAN })
  const inLocked = await connect(locked)
  await chmod(join(locked, 'locked'), 0o000)
  await chmod(join(locked, 'secret.vue'), 0o000)
  try {
    expect(await refusal(inLocked, 'check_code', { path: 'locked/a.vue' })).toBe('Cannot check `locked/a.vue`: it could not be read (EACCES).')
    // A file and a directory that are there and cannot be opened are findings, as they are for the command.
    for (const path of ['secret.vue', 'locked', '.']) {
      const result = await answer<CheckResult>(inLocked, 'check_code', { path })
      const errors = result.findings.filter((finding) => finding.rule === 'check-error')
      expect(errors.length, path).toBeGreaterThan(0)
      for (const finding of errors) expect(finding.found, path).toMatch(/^Cannot check this (?:file|directory): it could not be read \(EACCES\)\.$/)
      expect(JSON.stringify(result), path).not.toContain(root)
    }
  } finally {
    await chmod(join(locked, 'locked'), 0o755)
  }
})

// A server made with a registry and tokens of its own checks against them, and not against the
// ones the package was built with: what it lists is what it checks for.
test('`check_code` checks against the registry and the tokens the server was given', async () => {
  const withoutButton = { ...registry, components: registry.components.filter((component) => component.name !== 'VdButton') }
  const own = await connect(cwd, { registry: withoutButton, tokens: tokens.filter((token) => token.name !== 'space-xs') })
  const listed = await answer<{ components: { name: string }[] }>(own, 'list_components')
  expect(listed.components.map((component) => component.name)).not.toContain('VdButton')
  expect(await answer(own, 'check_code', { path: 'pages/index.vue' })).toEqual({ findings: [], filesChecked: 1 })
  const snippet = await answer<CheckResult>(own, 'check_code', { code: '<button style="padding: 4px">Betal</button>' })
  expect(snippet.findings.map((finding) => [finding.rule, finding.instead])).toEqual([
    ['no-hardcoded-size', '`var(--vd-space-2xs)` (2px) or `var(--vd-space-s)` (8px).'],
  ])
})

test('`check_code` with both a path and code, or with neither, is a tool error', async () => {
  const both = await refusal(client, 'check_code', { path: 'app.vue', code: CLEAN })
  expect(both).toBe('Give `path` or `code`, not both.')
  expect(await refusal(client, 'check_code', {})).toBe('Give `path` or `code`: there is nothing to check.')
})

test('`check_code` with a path that does not exist is a tool error', async () => {
  expect(await refusal(client, 'check_code', { path: 'pages/missing.vue' })).toBe(
    'Cannot check `pages/missing.vue`: it does not exist.',
  )
})

// The files outside the application have a finding in them, so a check that read one would not
// end in an error: it would answer with the finding.
test('`check_code` with a path outside the working directory is a tool error, and the file is not read', async () => {
  const outside = await application({ 'secret.vue': BAD })
  const refused = (path: string) => `Cannot check \`${path}\`: it is outside the working directory.`
  for (const path of [join(outside, 'secret.vue'), '../secret.vue', 'pages/../../secret.vue', '..', outside, '/'])
    expect(await refusal(client, 'check_code', { path }), path).toBe(refused(path))
  // A path outside is refused before it is looked for: the answer does not tell whether it exists.
  expect(await refusal(client, 'check_code', { path: '../missing.vue' })).toBe(refused('../missing.vue'))
})

test('`check_code` with a path that leads outside the working directory through a link is a tool error', async () => {
  const outside = await application({ 'secret.vue': BAD, 'pages/secret.vue': BAD })
  const inside = await application({ 'app.vue': CLEAN })
  await symlink(join(outside, 'secret.vue'), join(inside, 'linked.vue'))
  await symlink(join(outside, 'pages'), join(inside, 'linked'))
  const linked = await connect(inside)
  for (const path of ['linked.vue', 'linked/secret.vue', 'linked'])
    expect(await refusal(linked, 'check_code', { path }), path).toBe(`Cannot check \`${path}\`: it is outside the working directory.`)
  expect(await answer(linked, 'check_code', { path: 'app.vue' })).toEqual({ findings: [], filesChecked: 1 })
})

test('a working directory that is itself reached through a link is still the working directory', async () => {
  const real = await application({ 'app.vue': BAD })
  const link = join(root, 'link-to-application')
  await symlink(real, link)
  const linked = await connect(link)
  const result = await answer<CheckResult>(linked, 'check_code', { path: 'app.vue' })
  expect(result.findings.map((finding) => finding.file)).toEqual(['app.vue'])
})

test('every tool says when another version of the components is installed than the registry describes', async () => {
  const other = await application({
    'app.vue': CLEAN,
    'node_modules/@varde/vue/package.json': JSON.stringify({ name: '@varde/vue', version: '99.0.0' }),
  })
  const warned = await connect(other)
  const warning = `This registry describes @varde/vue ${registry.package.version} and 99.0.0 is installed, so a component may differ from what is said about it here.`
  expect(await answer(warned, 'list_components')).toMatchObject({ warning })
  expect(await answer(warned, 'get_component', { name: 'VdButton' })).toMatchObject({ name: 'VdButton', warning })
  expect(await answer(warned, 'search_tokens', { query: '16px' })).toMatchObject({ warning })
  expect(await answer(warned, 'check_code', { path: 'app.vue' })).toEqual({ findings: [], filesChecked: 1, warning })
  expect(await answer(warned, 'check_code', { code: CLEAN })).toMatchObject({ warning })
  // An error is the error only.
  expect(await refusal(warned, 'get_component', { name: 'VdButon' })).not.toContain('99.0.0')
})
