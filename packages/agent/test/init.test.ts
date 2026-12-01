import { mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest'
import { init, InitError } from '../src/init/init.ts'
import { agentsMd, MCP_SERVER_ENTRY, SKILL_MD } from '../src/init/templates.ts'
import { loadRegistry } from '../src/registry/load.ts'

// `init` in an application's directory: what it writes into an empty one, and what it leaves alone
// in one that has files already. The package is built before these tests run.

const registry = loadRegistry()
const SECTION = agentsMd(registry)

const AGENTS = 'AGENTS.md'
const SKILL = '.claude/skills/build-varde-screen/SKILL.md'
const MCP = '.mcp.json'
const PACKAGE = 'package.json'

const MCP_ALONE = `${JSON.stringify({ mcpServers: { varde: MCP_SERVER_ENTRY } }, null, 2)}\n`

const NO_SCRIPT = 'No `varde:check` script was added, because there is no `package.json` here: `npx varde check` does the same.'
/** What is said when a file of Claude Code's own is found: the file, and the line that imports `AGENTS.md` from where the file is. */
const importFrom = (file: string, line: string) =>
  `\`${file}\` is read by Claude Code in place of \`AGENTS.md\`: add the line \`${line}\` to it, so that Claude Code loads the Varde section.`

let root: string

/** A directory of its own under the temporary directory, with the given files in it. */
async function application(files: Record<string, string> = {}): Promise<string> {
  const cwd = await mkdtemp(join(root, 'application-'))
  for (const [file, text] of Object.entries(files)) {
    await mkdir(dirname(join(cwd, file)), { recursive: true })
    await writeFile(join(cwd, file), text)
  }
  return cwd
}

const read = (cwd: string, file: string) => readFile(join(cwd, file), 'utf8')

/** Every file under a directory, as a path from it, sorted. */
async function filesIn(cwd: string): Promise<string[]> {
  const entries = await readdir(cwd, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(cwd.length + 1))
    .sort()
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-agent-init-'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

test('an empty directory gets the instructions, the skill and the MCP configuration, and no `package.json`', async () => {
  const cwd = await application()
  expect(await init({ cwd, registry })).toEqual({ written: [AGENTS, SKILL, MCP], unchanged: [], notes: [NO_SCRIPT] })
  expect(await filesIn(cwd)).toEqual([SKILL, MCP, AGENTS].sort())
  expect(await read(cwd, AGENTS)).toBe(`${SECTION}\n`)
  expect(await read(cwd, SKILL)).toBe(SKILL_MD)
  expect(await read(cwd, MCP)).toBe(MCP_ALONE)
})

test('`.mcp.json` holds exactly the entry under `mcpServers.varde`', async () => {
  const cwd = await application()
  await init({ cwd, registry })
  expect(JSON.parse(await read(cwd, MCP))).toEqual({
    mcpServers: { varde: { command: 'node', args: ['node_modules/@varde/agent/dist/cli.js', 'mcp'] } },
  })
})

test('with a `package.json`, the script is added, and the other keys and the indentation are as they were', async () => {
  const manifest = { name: 'min-side', private: true, scripts: { dev: 'nuxt dev', build: 'nuxt build' }, dependencies: { nuxt: '^4.7.0' } }
  const cwd = await application({ [PACKAGE]: `${JSON.stringify(manifest, null, 4)}\n` })
  expect(await init({ cwd, registry })).toEqual({ written: [AGENTS, SKILL, MCP, PACKAGE], unchanged: [], notes: [] })
  const expected = { ...manifest, scripts: { ...manifest.scripts, 'varde:check': 'varde check' } }
  expect(await read(cwd, PACKAGE)).toBe(`${JSON.stringify(expected, null, 4)}\n`)
})

test('a `package.json` indented with tabs, without scripts and without a final newline, stays so', async () => {
  const manifest = { name: 'min-side', version: '1.0.0' }
  const cwd = await application({ [PACKAGE]: JSON.stringify(manifest, null, '\t') })
  await init({ cwd, registry })
  expect(await read(cwd, PACKAGE)).toBe(JSON.stringify({ ...manifest, scripts: { 'varde:check': 'varde check' } }, null, '\t'))
})

test('a `package.json` with lines that end in CRLF keeps them', async () => {
  const text = `${JSON.stringify({ name: 'min-side', scripts: { dev: 'nuxt dev' } }, null, 2)}\n`.replaceAll('\n', '\r\n')
  const cwd = await application({ [PACKAGE]: text })
  await init({ cwd, registry })
  expect(await read(cwd, PACKAGE)).toBe(text.replace('"nuxt dev"', '"nuxt dev",\r\n    "varde:check": "varde check"'))
})

test('a `varde:check` script the application has already is left as it is', async () => {
  const text = '{"name":"min-side","scripts":{"varde:check":"varde check pages"}}'
  const cwd = await application({ [PACKAGE]: text })
  expect(await init({ cwd, registry })).toEqual({ written: [AGENTS, SKILL, MCP], unchanged: [PACKAGE], notes: [] })
  expect(await read(cwd, PACKAGE)).toBe(text)
})

test('a second run reports everything unchanged and rewrites nothing', async () => {
  const cwd = await application({ [PACKAGE]: '{\n  "name": "min-side"\n}\n' })
  await init({ cwd, registry })
  const files = [AGENTS, SKILL, MCP, PACKAGE]
  // A time long past, so a file that was written again would show it whatever the clock's resolution.
  const then = new Date('2020-01-01T00:00:00Z')
  for (const file of files) await utimes(join(cwd, file), then, then)
  const before = await Promise.all(files.map((file) => read(cwd, file)))

  expect(await init({ cwd, registry })).toEqual({ written: [], unchanged: files, notes: [] })
  for (const file of files) expect((await stat(join(cwd, file))).mtimeMs, file).toBe(then.getTime())
  expect(await Promise.all(files.map((file) => read(cwd, file)))).toEqual(before)
})

test('an existing `AGENTS.md` keeps its text, with the section after it and a blank line between', async () => {
  const own = '# Min side\n\nRun `pnpm dev` to start the application.\n'
  const cwd = await application({ [AGENTS]: own })
  expect((await init({ cwd, registry })).written).toContain(AGENTS)
  expect(await read(cwd, AGENTS)).toBe(`${own}\n${SECTION}\n`)
})

test('an existing `AGENTS.md` that does not end with a newline gets one before the blank line', async () => {
  const cwd = await application({ [AGENTS]: '# Min side' })
  await init({ cwd, registry })
  expect(await read(cwd, AGENTS)).toBe(`# Min side\n\n${SECTION}\n`)
})

test('an edited section is replaced on the next run, and the text outside it kept', async () => {
  const before = '# Min side\n\nRun `pnpm dev` to start the application.\n\n'
  const after = '\n## Deploy\n\nPushed to `main`, it goes out.\n'
  const edited = '<!-- varde:start -->\n## Varde design system\n\nUse whatever you like.\n<!-- varde:end -->'
  const cwd = await application({ [AGENTS]: `${before}${edited}${after}` })
  expect(await init({ cwd, registry })).toMatchObject({ written: [AGENTS, SKILL, MCP], unchanged: [] })
  expect(await read(cwd, AGENTS)).toBe(`${before}${SECTION}${after}`)
  expect((await init({ cwd, registry })).unchanged).toContain(AGENTS)
})

test('an `AGENTS.md` with one marker and not the other stops the command, naming the file, and nothing is written', async () => {
  const text = '# Min side\n\n<!-- varde:start -->\n## Varde design system\n\n## Deploy\n'
  const cwd = await application({ [AGENTS]: text })
  await expect(init({ cwd, registry })).rejects.toThrow(/AGENTS\.md/)
  expect(await filesIn(cwd)).toEqual([AGENTS])
  expect(await read(cwd, AGENTS)).toBe(text)
})

test('an existing skill is overwritten', async () => {
  const cwd = await application({ [SKILL]: '---\nname: build-varde-screen\n---\n\nAn older text.\n' })
  expect((await init({ cwd, registry })).written).toContain(SKILL)
  expect(await read(cwd, SKILL)).toBe(SKILL_MD)
})

test('an existing `.mcp.json` keeps its other servers and its other keys', async () => {
  const existing = {
    $comment: 'The servers of this project.',
    mcpServers: { playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp'] }, varde: { command: 'npx', args: ['varde', 'mcp'] } },
  }
  const cwd = await application({ [MCP]: JSON.stringify(existing) })
  expect((await init({ cwd, registry })).written).toContain(MCP)
  const expected = { ...existing, mcpServers: { ...existing.mcpServers, varde: MCP_SERVER_ENTRY } }
  expect(await read(cwd, MCP)).toBe(`${JSON.stringify(expected, null, 2)}\n`)
})

test('a `.mcp.json` without `mcpServers` gets it', async () => {
  const cwd = await application({ [MCP]: '{}\n' })
  await init({ cwd, registry })
  expect(await read(cwd, MCP)).toBe(MCP_ALONE)
})

// Review Focus 5: the command stops before it has written anything.
test.each([
  ['is not valid JSON', '{ "mcpServers": { "playwright": {} }, }\n'],
  ['is empty', ''],
  ['is not an object', '[]\n'],
  ['has `mcpServers` that is a list', '{ "mcpServers": [] }\n'],
  ['has `mcpServers` that is a string', '{ "mcpServers": "varde" }\n'],
  ['has `mcpServers` that is null', '{ "mcpServers": null }\n'],
])('a `.mcp.json` that %s stops the command with an error naming the file, and no file is written or changed', async (_, text) => {
  const files = { [MCP]: text, [AGENTS]: '# Min side\n', [PACKAGE]: '{\n  "name": "min-side"\n}\n' }
  const cwd = await application(files)
  await expect(init({ cwd, registry })).rejects.toThrow(join(cwd, MCP))
  expect(await filesIn(cwd)).toEqual(Object.keys(files).sort())
  for (const [file, before] of Object.entries(files)) expect(await read(cwd, file), file).toBe(before)
})

test('a `package.json` that is not valid JSON, or whose scripts are not an object, stops the command the same way', async () => {
  for (const text of ['{ "name": ', '{ "scripts": "none" }', '"min-side"']) {
    const cwd = await application({ [PACKAGE]: text })
    await expect(init({ cwd, registry })).rejects.toThrow(join(cwd, PACKAGE))
    expect(await filesIn(cwd)).toEqual([PACKAGE])
    expect(await read(cwd, PACKAGE)).toBe(text)
  }
})

// Claude Code reads `AGENTS.md` only where there is no `CLAUDE.md`, `.claude/CLAUDE.md` or
// `CLAUDE.local.md` in the directory or above it. Where there is one, the section would go unread.

afterEach(() => {
  vi.unstubAllEnvs()
})

test('where no file of Claude Code is found, nothing is said about one', async () => {
  const cwd = await application({ [PACKAGE]: '{}\n' })
  expect((await init({ cwd, registry })).notes).toEqual([])
})

test('a `CLAUDE.md` in the directory is named, with the line to add to it, and is not edited', async () => {
  const cwd = await application({ 'CLAUDE.md': '# Min side\n', [PACKAGE]: '{}\n' })
  expect((await init({ cwd, registry })).notes).toEqual([importFrom('CLAUDE.md', '@AGENTS.md')])
  expect(await read(cwd, 'CLAUDE.md')).toBe('# Min side\n')
  // It is said again for as long as it holds.
  expect(await init({ cwd, registry })).toEqual({ written: [], unchanged: [AGENTS, SKILL, MCP, PACKAGE], notes: [importFrom('CLAUDE.md', '@AGENTS.md')] })
})

test('a `CLAUDE.local.md` in the directory is named', async () => {
  const cwd = await application({ 'CLAUDE.local.md': '', [PACKAGE]: '{}\n' })
  expect((await init({ cwd, registry })).notes).toEqual([importFrom('CLAUDE.local.md', '@AGENTS.md')])
})

// An import is read from where the file is that has it, so the line is the way from there.
test('a `.claude/CLAUDE.md` is named, with the line that leads from it to `AGENTS.md`', async () => {
  const cwd = await application({ '.claude/CLAUDE.md': '# Min side\n', [PACKAGE]: '{}\n' })
  expect((await init({ cwd, registry })).notes).toEqual([importFrom('.claude/CLAUDE.md', '@../AGENTS.md')])
})

test('a `CLAUDE.md` in a directory above is named, as the way to it from the directory', async () => {
  const workspace = await application({ 'CLAUDE.md': '# The workspace\n', 'apps/min-side/package.json': '{}\n' })
  const cwd = join(workspace, 'apps/min-side')
  expect((await init({ cwd, registry })).notes).toEqual([importFrom('../../CLAUDE.md', '@apps/min-side/AGENTS.md')])
  expect(await read(workspace, 'CLAUDE.md')).toBe('# The workspace\n')
})

test('of several, the one nearest the directory is named, and one note is given', async () => {
  const workspace = await application({ 'CLAUDE.md': '', '.claude/CLAUDE.md': '', 'app/CLAUDE.local.md': '', 'app/package.json': '{}\n' })
  expect((await init({ cwd: join(workspace, 'app'), registry })).notes).toEqual([importFrom('CLAUDE.local.md', '@AGENTS.md')])
})

test('a file that imports `AGENTS.md` already is not named', async () => {
  for (const text of ['@AGENTS.md\n', '# Min side\r\n\r\n@AGENTS.md\r\n\r\n## Claude Code\r\n', 'See @AGENTS.md for the design system.\n']) {
    const cwd = await application({ 'CLAUDE.md': text, [PACKAGE]: '{}\n' })
    expect((await init({ cwd, registry })).notes, text).toEqual([])
  }
  // Another file, or the name in code, is not the import.
  for (const text of ['@docs/AGENTS.md\n', 'Do not read `@AGENTS.md`.\n', 'me@AGENTS.md\n', '@AGENTS.md.bak\n']) {
    const cwd = await application({ 'CLAUDE.md': text, [PACKAGE]: '{}\n' })
    expect((await init({ cwd, registry })).notes, text).toEqual([importFrom('CLAUDE.md', '@AGENTS.md')])
  }
  const above = await application({ 'CLAUDE.md': '@app/AGENTS.md\n', 'app/package.json': '{}\n' })
  expect((await init({ cwd: join(above, 'app'), registry })).notes).toEqual([])
})

// The user's own `~/.claude/CLAUDE.md` is loaded alongside `AGENTS.md`: it does not stand in its place.
test('the `.claude/CLAUDE.md` of the home directory does not count', async () => {
  const home = await application({ '.claude/CLAUDE.md': '# Mine\n', 'dev/min-side/package.json': '{}\n' })
  vi.stubEnv('HOME', home)
  vi.stubEnv('USERPROFILE', home)
  expect((await init({ cwd: join(home, 'dev/min-side'), registry })).notes).toEqual([])
  // A `CLAUDE.md` of the home directory itself is a file in a directory above, and counts.
  await writeFile(join(home, 'CLAUDE.md'), '')
  expect((await init({ cwd: join(home, 'dev/min-side'), registry })).notes).toEqual([importFrom('../../CLAUDE.md', '@dev/min-side/AGENTS.md')])
})

test('both notes are given where both hold, the one about Claude Code first', async () => {
  const cwd = await application({ 'CLAUDE.md': '' })
  expect((await init({ cwd, registry })).notes).toEqual([importFrom('CLAUDE.md', '@AGENTS.md'), NO_SCRIPT])
})

// What `init` writes, it writes in the application. A link that leads out of it is not followed.

test.each([
  ['`AGENTS.md`', AGENTS, 'file'],
  ['`.mcp.json`', MCP, 'file'],
  ['`package.json`', PACKAGE, 'file'],
  ['the skill', SKILL, 'file'],
  ['the directory of the skill', '.claude/skills/build-varde-screen', 'dir'],
  ['`.claude`', '.claude', 'dir'],
] as const)('%s as a link to outside the directory stops the command, and nothing is written there or here', async (_, target, kind) => {
  const outside = await application({ 'file.json': '{}\n' })
  const cwd = await application({})
  await mkdir(dirname(join(cwd, target)), { recursive: true })
  await symlink(kind === 'file' ? join(outside, 'file.json') : outside, join(cwd, target))
  const failed = await init({ cwd, registry }).catch((error: unknown) => error)
  expect(failed).toBeInstanceOf(InitError)
  expect((failed as Error).message).toContain(join(cwd, target.startsWith('.claude') ? SKILL : target))
  expect((failed as Error).message).toMatch(/outside/)
  expect(await filesIn(outside)).toEqual(['file.json'])
  expect(await read(outside, 'file.json')).toBe('{}\n')
  expect(await filesIn(cwd)).toEqual([])
})

test('a link to a file outside that is not there yet is refused too', async () => {
  const outside = await application({})
  const cwd = await application({})
  await symlink(join(outside, 'AGENTS.md'), join(cwd, AGENTS))
  await expect(init({ cwd, registry })).rejects.toBeInstanceOf(InitError)
  expect(await filesIn(outside)).toEqual([])
})

test('a link that stays inside the directory is written through', async () => {
  const cwd = await application({ 'docs/agents.md': '# Min side\n', 'tools/claude/keep.txt': '', [PACKAGE]: '{}\n' })
  await symlink('docs/agents.md', join(cwd, AGENTS))
  await symlink('tools/claude', join(cwd, '.claude'))
  expect(await init({ cwd, registry })).toEqual({ written: [AGENTS, SKILL, MCP, PACKAGE], unchanged: [], notes: [] })
  expect(await read(cwd, 'docs/agents.md')).toBe(`# Min side\n\n${SECTION}\n`)
  expect(await read(cwd, 'tools/claude/skills/build-varde-screen/SKILL.md')).toBe(SKILL_MD)
})

test('a directory that is itself reached through a link is written in', async () => {
  const real = await application({ [PACKAGE]: '{}\n' })
  const link = join(root, 'link-to-application')
  await symlink(real, link)
  expect((await init({ cwd: link, registry })).written).toEqual([AGENTS, SKILL, MCP, PACKAGE])
  expect(await read(real, AGENTS)).toBe(`${SECTION}\n`)
})

// The line endings of `AGENTS.md` are the file's own.

test('an `AGENTS.md` with lines that end in CRLF gets the section with the same, appended and replaced', async () => {
  const crlf = (text: string) => text.replaceAll('\n', '\r\n')
  const own = crlf('# Min side\n\nRun `pnpm dev`.\n')
  const cwd = await application({ [AGENTS]: own })
  await init({ cwd, registry })
  expect(await read(cwd, AGENTS)).toBe(`${own}${crlf(`\n${SECTION}\n`)}`)
  expect((await init({ cwd, registry })).unchanged).toContain(AGENTS)

  const edited = crlf('# Min side\n\n<!-- varde:start -->\nAn older section.\n<!-- varde:end -->\n\n## Deploy\n')
  const other = await application({ [AGENTS]: edited })
  await init({ cwd: other, registry })
  expect(await read(other, AGENTS)).toBe(crlf(`# Min side\n\n${SECTION}\n\n## Deploy\n`))
  expect((await read(other, AGENTS)).replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
})

test.each([
  ['two start lines', '<!-- varde:start -->\nOne.\n<!-- varde:start -->\nTwo.\n<!-- varde:end -->\n'],
  ['two end lines', '<!-- varde:start -->\nOne.\n<!-- varde:end -->\nMine.\n<!-- varde:end -->\n'],
  ['two sections', '<!-- varde:start -->\nOne.\n<!-- varde:end -->\n\n<!-- varde:start -->\nTwo.\n<!-- varde:end -->\n'],
  ['the end line before the start line', '<!-- varde:end -->\nOne.\n<!-- varde:start -->\n'],
  ['only the end line', '# Min side\n\n<!-- varde:end -->\n'],
])('an `AGENTS.md` with %s stops the command, naming the file, and nothing is written', async (_, text) => {
  const cwd = await application({ [AGENTS]: text })
  const failed = await init({ cwd, registry }).catch((error: unknown) => error)
  expect(failed).toBeInstanceOf(InitError)
  expect((failed as Error).message).toContain(join(cwd, AGENTS))
  expect(await filesIn(cwd)).toEqual([AGENTS])
  expect(await read(cwd, AGENTS)).toBe(text)
})

test('`InitError` is exported from the entry of the package', async () => {
  expect((await import('../src/index.ts')).InitError).toBe(InitError)
})
