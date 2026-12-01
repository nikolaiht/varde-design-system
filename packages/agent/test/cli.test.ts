import { execFile } from 'node:child_process'
import { access, chmod, constants, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, test } from 'vitest'
import type { CheckResult } from '../src/guardrails/check.ts'
import { loadRegistry } from '../src/registry/load.ts'

// The `varde` command as it is installed: the compiled `dist/cli.js`, started with Node in an
// application's directory. The package is built before these tests run.

const CLI = fileURLToPath(new URL('../dist/cli.js', import.meta.url))

const CLEAN = '<template>\n  <VdButton>Betal faktura</VdButton>\n</template>\n'
const BAD = '<template>\n  <button>Betal faktura</button>\n</template>\n'
const BROKEN = '<template>\n  <div />\n</template>\n\n<style lang="less">\n.a { color: @brand; }\n</style>\n'

let root: string

async function application(files: Record<string, string>): Promise<string> {
  const cwd = await mkdtemp(join(root, 'application-'))
  for (const [file, text] of Object.entries(files)) {
    await mkdir(dirname(join(cwd, file)), { recursive: true })
    await writeFile(join(cwd, file), text)
  }
  return cwd
}

/** Runs `varde` with the arguments in the directory, and gives what it wrote and how it ended. */
function varde(cwd: string, ...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [CLI, ...args], { cwd }, (error, stdout, stderr) => {
      if (error && typeof error.code !== 'number') reject(error)
      else resolve({ code: error ? (error.code as number) : 0, stdout, stderr })
    })
  })
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-agent-cli-'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

test('the compiled command can be run as a program', async () => {
  expect((await readFile(CLI, 'utf8')).split('\n')[0]).toBe('#!/usr/bin/env node')
  await expect(access(CLI, constants.X_OK)).resolves.toBeUndefined()
})

// The application has an ESLint set-up of its own, an old one: nothing is said about it.
test('`check` without a finding ends with 0', async () => {
  const cwd = await application({ 'app.vue': CLEAN, 'pages/index.vue': CLEAN, '.eslintignore': '*.vue\n' })
  expect(await varde(cwd, 'check')).toEqual({ code: 0, stdout: 'No findings in 2 files.\n', stderr: '' })
})

test('`check` with a finding prints it and ends with 1', async () => {
  const cwd = await application({ 'app.vue': CLEAN, 'pages/index.vue': BAD })
  const { code, stdout, stderr } = await varde(cwd, 'check')
  expect(code).toBe(1)
  expect(stderr).toBe('')
  expect(stdout).toMatch(/^pages\/index\.vue:2:3 {2}no-raw-element\n {2}Raw `<button>` element\.\n {2}Why: /)
  expect(stdout).toContain('\n  Use instead: `VdButton` from `@varde/vue`.\n')
  expect(stdout).toMatch(/\n\n1 finding in 1 of 2 files\.\n$/)
})

test('`check` takes the paths to check', async () => {
  const cwd = await application({ 'app.vue': BAD, 'pages/index.vue': CLEAN, 'pages/faktura.vue': CLEAN })
  expect(await varde(cwd, 'check', 'pages')).toMatchObject({ code: 0, stdout: 'No findings in 2 files.\n' })
  expect(await varde(cwd, 'check', 'pages', 'app.vue')).toMatchObject({ code: 1 })
})

test('`check` with something it could not check ends with 2, also when there are other findings', async () => {
  const cwd = await application({ 'app.vue': BROKEN, 'pages/index.vue': BAD })
  const { code, stdout } = await varde(cwd, 'check')
  expect(code).toBe(2)
  expect(stdout).toContain('app.vue:5:1  check-error\n')
  expect(stdout).toMatch(/\n2 findings in 2 of 2 files\.\n$/)
  expect(await varde(cwd, 'check', 'missing.vue')).toMatchObject({ code: 2 })
})

test.skipIf(process.getuid?.() === 0)('`check` over a directory it cannot look in says so as a finding, and ends with 2', async () => {
  const cwd = await application({ 'app.vue': CLEAN, 'locked/a.vue': BAD })
  await chmod(join(cwd, 'locked'), 0o000)
  try {
    const { code, stdout, stderr } = await varde(cwd, 'check')
    expect({ code, stderr }).toEqual({ code: 2, stderr: '' })
    expect(stdout).toContain('locked:1:1  check-error\n  Cannot check this directory: it could not be read (EACCES).\n')
    expect(stdout).toMatch(/\n1 finding in 1 of 2 files\.\n$/)
  } finally {
    await chmod(join(cwd, 'locked'), 0o755)
  }
})

test('`check --format json` prints the result as JSON', async () => {
  const cwd = await application({ 'app.vue': CLEAN, 'pages/index.vue': BAD })
  const { code, stdout } = await varde(cwd, 'check', '--format', 'json')
  expect(code).toBe(1)
  const result = JSON.parse(stdout) as CheckResult
  expect(result.filesChecked).toBe(2)
  expect(result.findings).toHaveLength(1)
  expect(result.findings[0]).toMatchObject({ file: 'pages/index.vue', line: 2, column: 3, rule: 'no-raw-element' })
  expect(await varde(cwd, 'check', 'app.vue', '--format=json')).toMatchObject({
    code: 0,
    stdout: `${JSON.stringify({ findings: [], filesChecked: 1 }, null, 2)}\n`,
  })
})

test('`check` with a format it does not have, or an option it does not have, is bad usage', async () => {
  const cwd = await application({ 'app.vue': CLEAN })
  const format = await varde(cwd, 'check', '--format', 'xml')
  expect(format).toMatchObject({ code: 2, stdout: '' })
  expect(format.stderr).toContain('--format')
  expect(format.stderr).toContain('Usage: varde')
  expect(await varde(cwd, 'check', '--fix')).toMatchObject({ code: 2, stdout: '' })
})

test('the version warning goes to stderr, so the output is still the result', async () => {
  const cwd = await application({
    'app.vue': CLEAN,
    'node_modules/@varde/vue/package.json': JSON.stringify({ name: '@varde/vue', version: '99.0.0' }),
  })
  const text = await varde(cwd, 'check')
  expect(text).toMatchObject({ code: 0, stdout: 'No findings in 1 file.\n' })
  expect(text.stderr).not.toContain(cwd)
  expect(text.stderr).toMatch(/^Warning: This registry describes @varde\/vue .* 99\.0\.0 is installed, .*\.\n$/)
  const json = await varde(cwd, 'check', '--format', 'json')
  expect((JSON.parse(json.stdout) as CheckResult).warning).toContain('99.0.0')
  expect(json.stderr).toBe(text.stderr)
})

test('`component` lists every component with its purpose', async () => {
  const { code, stdout } = await varde(root, 'component')
  expect(code).toBe(0)
  const lines = stdout.trimEnd().split('\n')
  const registry = loadRegistry()
  expect(lines).toHaveLength(registry.components.length)
  for (const [index, component] of registry.components.entries()) {
    expect(lines[index]).toMatch(new RegExp(`^${component.name} +`))
    expect(lines[index]?.endsWith(component.purpose)).toBe(true)
  }
})

test('`component <name>` prints what is known about the component', async () => {
  const button = loadRegistry().components.find((component) => component.name === 'VdButton')
  if (!button) throw new Error('The registry has no VdButton.')
  const { code, stdout, stderr } = await varde(root, 'component', 'VdButton')
  expect(code).toBe(0)
  expect(stderr).toBe('')
  expect(stdout).toContain(button.purpose)
  expect(stdout).toContain(button.import)
  for (const prop of button.props) expect(stdout, prop.name).toContain(`\`${prop.name}\``)
  for (const line of [...button.useWhen, ...button.accessibility, ...button.composition]) expect(stdout).toContain(line)
  for (const { situation, instead } of button.avoidWhen) expect(stdout).toContain(`${situation} Use instead: ${instead}`)
  for (const example of button.examples) expect(stdout).toContain(example.source.trimEnd())
  // It is text to read, not the registry entry.
  expect(() => JSON.parse(stdout) as unknown).toThrow()
})

test('`component <name> --json` prints the registry entry', async () => {
  const button = loadRegistry().components.find((component) => component.name === 'VdButton')
  const { code, stdout } = await varde(root, 'component', 'VdButton', '--json')
  expect(code).toBe(0)
  expect(JSON.parse(stdout)).toEqual(button)
})

test('`component` with a name that is not a component names the nearest ones and ends with 2', async () => {
  const { code, stdout, stderr } = await varde(root, 'component', 'VdButon')
  expect(code).toBe(2)
  expect(stdout).toBe('')
  expect(stderr).toMatch(/^There is no component called `VdButon`\. The nearest are `VdButton`, /)
})

test('without a command, and with `--help`, the usage is printed and names every command', async () => {
  const bare = await varde(root)
  expect(bare.code).toBe(0)
  expect(bare.stderr).toBe('')
  expect(bare.stdout).toMatch(/^Usage: varde <command>/)
  expect(bare.stdout).toContain('varde check [paths…] [--format text|json]')
  expect(bare.stdout).toContain('varde component [name] [--json]')
  expect(await varde(root, '--help')).toEqual(bare)
  expect(await varde(root, 'check', '--help')).toEqual(bare)
  expect(bare.stdout).toContain('varde tokens <words…>')
  expect(bare.stdout).toContain('varde mcp')
  expect(await varde(root, 'tokens', '--help')).toEqual(bare)
  expect(await varde(root, 'mcp', '--help')).toEqual(bare)
  expect(bare.stdout).toContain('varde init\n')
  expect(await varde(root, 'init', '--help')).toEqual(bare)
})

const RESTART = 'Restart your coding agent so that it loads the instructions, the skill and the MCP server.'
const NO_SCRIPT = 'No `varde:check` script was added, because there is no `package.json` here: `npx varde check` does the same.'

// The directory has no `node_modules`: what `init` writes is read from the package the command is in.
test('`init` writes the instructions, the skill and the MCP configuration, says what it wrote, and ends with 0', async () => {
  const cwd = await application({ 'package.json': '{\n  "name": "min-side"\n}\n' })
  expect(await varde(cwd, 'init')).toEqual({
    code: 0,
    stdout: ['Wrote AGENTS.md', 'Wrote .claude/skills/build-varde-screen/SKILL.md', 'Wrote .mcp.json', 'Wrote package.json', RESTART, ''].join('\n'),
    stderr: '',
  })
  const agents = await readFile(join(cwd, 'AGENTS.md'), 'utf8')
  for (const component of loadRegistry().components) expect(agents).toContain(`- \`${component.name}\`: ${component.purpose}\n`)
  expect(await readFile(join(cwd, '.claude/skills/build-varde-screen/SKILL.md'), 'utf8')).toMatch(/^---\nname: build-varde-screen\n/)
  expect(JSON.parse(await readFile(join(cwd, '.mcp.json'), 'utf8'))).toEqual({
    mcpServers: { varde: { command: 'node', args: ['node_modules/@varde/agent/dist/cli.js', 'mcp'] } },
  })
  expect(JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8'))).toEqual({ name: 'min-side', scripts: { 'varde:check': 'varde check' } })
})

test('`init` run again says that everything is unchanged', async () => {
  const cwd = await application({})
  await varde(cwd, 'init')
  expect(await varde(cwd, 'init')).toEqual({
    code: 0,
    stdout: ['Unchanged AGENTS.md', 'Unchanged .claude/skills/build-varde-screen/SKILL.md', 'Unchanged .mcp.json', NO_SCRIPT, RESTART, ''].join('\n'),
    stderr: '',
  })
})

test('`init` beside a `CLAUDE.md` says after the files that the instructions are to be imported from it', async () => {
  const cwd = await application({ 'CLAUDE.md': '# Min side\n', 'package.json': '{}\n' })
  const { code, stdout, stderr } = await varde(cwd, 'init')
  expect({ code, stderr }).toEqual({ code: 0, stderr: '' })
  expect(stdout.split('\n').slice(4)).toEqual([
    '`CLAUDE.md` is read by Claude Code in place of `AGENTS.md`: add the line `@AGENTS.md` to it, so that Claude Code loads the Varde section.',
    RESTART,
    '',
  ])
  expect(await readFile(join(cwd, 'CLAUDE.md'), 'utf8')).toBe('# Min side\n')
})

// A description that is two paragraphs is one item of the list: every line of it is set in.
test('`component <name>` sets every paragraph of a description in under its item', async () => {
  const close = loadRegistry().components.find((component) => component.name === 'VdDialog')?.events.find((event) => event.name === 'close')
  const [first, second] = close?.description.split('\n\n') ?? []
  expect(second).toBeDefined()
  const { stdout } = await varde(root, 'component', 'VdDialog')
  expect(stdout).toContain(`- \`close\`: \`[]\`\n  ${first}\n\n  ${second}\n  ${close?.guidance}\n`)
  expect(stdout.split('\n')).not.toContain(second)
})

test('`init` over a `.mcp.json` that is not valid JSON names the file on stderr, writes nothing and ends with 2', async () => {
  const cwd = await application({ '.mcp.json': '{ "mcpServers": ' })
  const { code, stdout, stderr } = await varde(cwd, 'init')
  expect({ code, stdout }).toEqual({ code: 2, stdout: '' })
  expect(stderr).toContain('.mcp.json is not valid JSON')
  // It is what is in the application that is wrong, not how the command was run.
  expect(stderr).not.toContain('Usage: varde')
  expect(stderr.trimEnd().split('\n')).toHaveLength(1)
  await expect(access(join(cwd, 'AGENTS.md'))).rejects.toThrow()
  expect(await readFile(join(cwd, '.mcp.json'), 'utf8')).toBe('{ "mcpServers": ')
})

test('`init` takes no arguments', async () => {
  const cwd = await application({})
  const extra = await varde(cwd, 'init', 'pages')
  expect(extra).toMatchObject({ code: 2, stdout: '' })
  expect(extra.stderr).toMatch(/^`varde init` takes no arguments\.\n\nUsage: varde <command>/)
  await expect(access(join(cwd, 'AGENTS.md'))).rejects.toThrow()
})

test('`tokens` prints the tokens that match the words, one on a line: how to use it, its value and what it is for', async () => {
  const { code, stdout, stderr } = await varde(root, 'tokens', 'subtle', 'text')
  expect({ code, stderr }).toEqual({ code: 0, stderr: '' })
  // The two that have both words, then the ones that have one of them, eight in all.
  const lines = stdout.split('\n')
  expect(lines.slice(0, 2)).toEqual([
    'var(--vd-color-text-subtle)     #676257  Secondary text such as descriptions, hints and metadata.',
    'var(--vd-color-text-default)    #23211c  Body text and headings on any neutral or subtle surface.',
  ])
  expect(lines).toHaveLength(9)
  expect(lines[8]).toBe('')
  // The words are one search, however they are divided into arguments.
  expect((await varde(root, 'tokens', 'subtle text')).stdout).toBe(stdout)
})

test('`tokens` with a value prints the tokens nearest to it, a length in px', async () => {
  const { code, stdout } = await varde(root, 'tokens', 'about', '16px')
  expect(code).toBe(0)
  const lines = stdout.trimEnd().split('\n')
  expect(lines).toHaveLength(8)
  // A search by value says of each token whether it has that very value or is the nearest to it.
  expect(lines[0]).toBe('var(--vd-space-m)      16px  exact    The default gap between sibling elements and the padding of a control.')
  expect(lines[3]).toBe('var(--vd-font-size-l)  18px  nearest  Lead paragraphs and the smallest heading.')
  expect((await varde(root, 'tokens', '#1f5a3b')).stdout).toMatch(/^var\(--vd-color-text-action\) +#1f5a3b +exact +Text of links /)
  expect((await varde(root, 'tokens', '1px')).stdout).toMatch(/^var\(--vd-border-width-default\) +1px +exact /)
})

// A value can begin with a dash, and so can a word: neither is an option of the command.
test('`tokens` takes words that begin with a dash as words', async () => {
  const negative = await varde(root, 'tokens', '-4px')
  expect({ code: negative.code, stderr: negative.stderr }).toEqual({ code: 0, stderr: '' })
  expect(negative.stdout).toMatch(/^var\(--vd-space-xs\) +4px +exact /)
  expect((await varde(root, 'tokens', 'margin', '-4px')).stdout).toBe(negative.stdout)
  expect((await varde(root, 'tokens', '--', '-4px')).stdout).toBe(negative.stdout)
  expect((await varde(root, 'tokens', '--vd-space-xs')).stdout).toMatch(/^var\(--vd-space-xs\) +4px +Gap between tightly related items/)
  expect((await varde(root, 'tokens', '-x', '--subtle', 'text')).stdout).toMatch(/^var\(--vd-color-text-subtle\) /)
  // After `--` even `--help` is a word.
  expect(await varde(root, 'tokens', '--', '--help')).toMatchObject({ code: 0, stdout: '', stderr: 'No token matches `--help`.\n' })
  expect((await varde(root, 'tokens', '-h')).stdout).toMatch(/^Usage: varde <command>/)
})

test('`tokens` that finds none says so on stderr and ends with 0, and without words it is bad usage', async () => {
  expect(await varde(root, 'tokens', 'zebra')).toEqual({ code: 0, stdout: '', stderr: 'No token matches `zebra`.\n' })
  const bare = await varde(root, 'tokens')
  expect(bare).toMatchObject({ code: 2, stdout: '' })
  expect(bare.stderr).toMatch(/^`varde tokens` takes the words or the value to search for\.\n\nUsage: varde <command>/)
})

test('`mcp` takes no arguments', async () => {
  const extra = await varde(root, 'mcp', 'now')
  expect(extra).toMatchObject({ code: 2, stdout: '' })
  expect(extra.stderr).toMatch(/^`varde mcp` takes no arguments\.\n\nUsage: varde <command>/)
})

test('a command it does not have is bad usage: the usage on stderr, and 2', async () => {
  const { code, stdout, stderr } = await varde(root, 'chek')
  expect(code).toBe(2)
  expect(stdout).toBe('')
  expect(stderr).toMatch(/^Unknown command `chek`\.\n\nUsage: varde <command>/)
})
