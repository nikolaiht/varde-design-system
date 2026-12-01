import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import varde from '../src/eslint.ts'
import { check } from '../src/guardrails/check.ts'
import type { Finding } from '../src/guardrails/check.ts'
import { loadRegistry } from '../src/registry/load.ts'
import { loadTokens } from '../src/tokens/tokens.ts'

// `check` over applications written to a temporary directory. It reads the registry the build of
// this package wrote, so the package is built before these tests run.

const CLEAN = `<script setup lang="ts">
import { VdButton } from '@varde/vue'
</script>

<template>
  <VdButton>Betal faktura</VdButton>
</template>

<style scoped>
.page {
  padding: var(--vd-space-m);
}
</style>
`

const BAD = `<template>
  <button>Betal faktura</button>
</template>

<style scoped>
.page {
  padding: 4px;
}
</style>
`

let root: string

/** A directory of its own under the temporary directory, with the given files in it. */
async function application(files: Record<string, string>): Promise<string> {
  const cwd = await mkdtemp(join(root, 'application-'))
  for (const [file, text] of Object.entries(files)) {
    await mkdir(dirname(join(cwd, file)), { recursive: true })
    await writeFile(join(cwd, file), text)
  }
  return cwd
}

/** Where each finding is and which rule made it: `pages/bad.vue:2:3 no-raw-element`. */
function places(findings: Finding[]): string[] {
  return findings.map((finding) => `${finding.file}:${finding.line}:${finding.column} ${finding.rule}`)
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-agent-check-'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

test('every `.vue` file under the directory is checked, and a finding has the four parts of its message', async () => {
  const cwd = await application({ 'pages/clean.vue': CLEAN, 'pages/bad.vue': BAD, 'pages/notes.md': '<button>' })
  const result = await check({ cwd })
  expect(result.filesChecked).toBe(2)
  expect(result).not.toHaveProperty('warning')
  expect(places(result.findings)).toEqual(['pages/bad.vue:2:3 no-raw-element', 'pages/bad.vue:7:12 no-hardcoded-size'])
  expect(result.findings[0]).toEqual({
    file: 'pages/bad.vue',
    line: 2,
    column: 3,
    endLine: 2,
    endColumn: 11,
    rule: 'no-raw-element',
    found: 'Raw `<button>` element.',
    why: expect.stringMatching(/^Varde has a component for this, .+\.$/),
    instead: '`VdButton` from `@varde/vue`.',
    more: 'MCP tool `get_component` with name "VdButton", or `npx varde component VdButton`.',
  })
  expect(result.findings[1]).toMatchObject({ found: 'Hard-coded size `4px` in `padding`.', endLine: 7, endColumn: 15 })
})

test('findings are sorted by file, then line, then column', async () => {
  const cwd = await application({
    'b.vue': '<template>\n  <button>b</button> <button>c</button>\n</template>\n',
    'a/z.vue': BAD,
    'a.vue': '<template>\n  <div style="padding: 4px">\n    <button>a</button>\n  </div>\n</template>\n',
  })
  expect(places((await check({ cwd })).findings)).toEqual([
    'a.vue:2:24 no-hardcoded-size',
    'a.vue:3:5 no-raw-element',
    'a/z.vue:2:3 no-raw-element',
    'a/z.vue:7:12 no-hardcoded-size',
    'b.vue:2:3 no-raw-element',
    'b.vue:2:22 no-raw-element',
  ])
})

test('a path is a file, or a directory that is checked with everything under it', async () => {
  const cwd = await application({
    'app.vue': BAD,
    'pages/index.vue': BAD,
    'pages/faktura/[id].vue': BAD,
    'components/Clean.vue': CLEAN,
    'other/untouched.vue': BAD,
  })
  const result = await check({ cwd, paths: ['pages', 'components/Clean.vue', join(cwd, 'app.vue')] })
  expect(result.filesChecked).toBe(4)
  expect([...new Set(result.findings.map((finding) => finding.file))]).toEqual([
    'app.vue',
    'pages/faktura/[id].vue',
    'pages/index.vue',
  ])
})

test('a file that is named twice is checked once', async () => {
  const cwd = await application({ 'pages/index.vue': BAD })
  const result = await check({ cwd, paths: ['pages', 'pages/index.vue', './pages/index.vue'] })
  expect(result.filesChecked).toBe(1)
  expect(result.findings).toHaveLength(2)
})

test('a path that does not exist is a `check-error`', async () => {
  const cwd = await application({ 'pages/index.vue': CLEAN })
  const result = await check({ cwd, paths: ['pages/index.vue', 'pages/missing.vue'] })
  expect(result.filesChecked).toBe(2)
  expect(result.findings).toEqual([
    {
      file: 'pages/missing.vue',
      line: 1,
      column: 1,
      endLine: 1,
      endColumn: 1,
      rule: 'check-error',
      found: 'Cannot check this file: it does not exist.',
      why: expect.stringMatching(/\.$/),
      instead: expect.stringMatching(/\.$/),
      more: expect.stringMatching(/\.$/),
    },
  ])
})

test.skipIf(process.getuid?.() === 0)('a file that cannot be read is a `check-error` that says why', async () => {
  const cwd = await application({ 'pages/locked.vue': BAD, 'pages/index.vue': CLEAN })
  await chmod(join(cwd, 'pages/locked.vue'), 0o000)
  const result = await check({ cwd })
  expect(result.filesChecked).toBe(2)
  expect(places(result.findings)).toEqual(['pages/locked.vue:1:1 check-error'])
  // The reason is the code of the error, without the path of the file on this machine.
  expect(result.findings[0]?.found).toBe('Cannot check this file: it could not be read (EACCES).')
})

test.skipIf(process.getuid?.() === 0)('a directory that cannot be read is one `check-error` that names it, and the rest is still checked', async () => {
  const cwd = await application({ 'pages/locked/a.vue': BAD, 'pages/locked/b.vue': BAD, 'pages/index.vue': BAD, 'app.vue': CLEAN })
  await chmod(join(cwd, 'pages/locked'), 0o000)
  try {
    const result = await check({ cwd })
    expect(places(result.findings)).toEqual(['pages/index.vue:2:3 no-raw-element', 'pages/index.vue:7:12 no-hardcoded-size', 'pages/locked:1:1 check-error'])
    expect(result.findings[2]).toMatchObject({
      file: 'pages/locked',
      found: 'Cannot check this directory: it could not be read (EACCES).',
      why: 'What cannot be read is not checked, so a problem in it would not be found.',
    })
    // The two files that were read, and the directory that was not.
    expect(result.filesChecked).toBe(3)
    expect(places((await check({ cwd, paths: ['pages/locked'] })).findings)).toEqual(['pages/locked:1:1 check-error'])
    expect(places((await check({ cwd, paths: ['pages/locked/a.vue'] })).findings)).toEqual(['pages/locked/a.vue:1:1 check-error'])
  } finally {
    await chmod(join(cwd, 'pages/locked'), 0o755)
  }
})

test('what could not be checked says where to read more: the tool and the command', async () => {
  const cwd = await application({})
  const result = await check({ cwd, paths: ['missing.vue'] })
  expect(result.findings[0]?.more).toBe('MCP tool `check_code`, or `npx varde check --help`.')
})

test('a file that is not a `.vue` file is not checked, also when it is named', async () => {
  const cwd = await application({ 'main.ts': 'export const a = 1\n', 'index.html': '<button>x</button>' })
  expect(await check({ cwd, paths: ['main.ts', 'index.html'] })).toEqual({ findings: [], filesChecked: 0 })
})

test('a named file that is not a `.vue` file is not counted among the files checked', async () => {
  const cwd = await application({ 'main.ts': '<button>x</button>', 'pages/bad.vue': BAD, 'notes.vue.md': BAD })
  const result = await check({ cwd, paths: ['main.ts', 'pages/bad.vue', 'notes.vue.md'] })
  expect(result.filesChecked).toBe(1)
  expect(new Set(result.findings.map((finding) => finding.file))).toEqual(new Set(['pages/bad.vue']))
})

test('what is installed and what is built is not checked', async () => {
  const cwd = await application({
    'app.vue': CLEAN,
    'node_modules/some-package/Thing.vue': BAD,
    'packages/ui/node_modules/some-package/Thing.vue': BAD,
    '.nuxt/components.vue': BAD,
    '.output/server/page.vue': BAD,
    'dist/page.vue': BAD,
    'coverage/page.vue': BAD,
    'storybook-static/page.vue': BAD,
    'packages/ui/dist/page.vue': BAD,
  })
  expect(await check({ cwd })).toEqual({ findings: [], filesChecked: 1 })
  expect(await check({ cwd, paths: ['.'] })).toEqual({ findings: [], filesChecked: 1 })
})

// What a tool keeps for itself is in a directory whose name starts with a full stop.
test('nothing in a directory whose name starts with a full stop is checked, wherever it is', async () => {
  const cwd = await application({
    'app.vue': CLEAN,
    '.git/page.vue': BAD,
    '.claude/worktrees/other/app.vue': BAD,
    '.vercel/output/page.vue': BAD,
    'packages/ui/.cache/page.vue': BAD,
    'pages/.hidden.vue': CLEAN,
  })
  expect(await check({ cwd })).toEqual({ findings: [], filesChecked: 2 })
  // A directory that is named is checked: it is what was asked for.
  expect((await check({ cwd, paths: ['.git'] })).filesChecked).toBe(1)
})

test('code is checked as a file called `<snippet>`', async () => {
  const cwd = await application({})
  const result = await check({ cwd, code: BAD })
  expect(result.filesChecked).toBe(1)
  expect(places(result.findings)).toEqual(['<snippet>:2:3 no-raw-element', '<snippet>:7:12 no-hardcoded-size'])
  expect(await check({ cwd, code: CLEAN })).toEqual({ findings: [], filesChecked: 1 })
})

test('code that is a piece of a template is checked as a template, and placed where it is in the code', async () => {
  const cwd = await application({})
  const result = await check({ cwd, code: '<div class="page">\n  <button style="color: #fff">Betal</button>\n</div>' })
  expect(places(result.findings)).toEqual(['<snippet>:2:3 no-raw-element', '<snippet>:2:25 no-hardcoded-color'])
  expect(result.findings[0]).toMatchObject({ endLine: 2, endColumn: 31 })
  expect(result.findings[1]).toMatchObject({ endLine: 2, endColumn: 29 })
})

test('a `<template>` inside a piece of a template does not make it a whole file', async () => {
  const cwd = await application({})
  const code = '<VdStack>\n  <template v-if="open">\n    <button>Lukk</button>\n  </template>\n</VdStack>'
  expect(places((await check({ cwd, code })).findings)).toEqual(['<snippet>:3:5 no-raw-element'])
})

test('code that is only a style block or only a script is a whole file', async () => {
  const cwd = await application({})
  const style = await check({ cwd, code: '<style>\n.a { color: #fff; }\n</style>' })
  expect(places(style.findings)).toEqual(['<snippet>:2:13 no-hardcoded-color'])
  const script = await check({ cwd, code: '<script setup lang="ts">\nconst a: number = 1\n</script>' })
  expect(script).toEqual({ findings: [], filesChecked: 1 })
})

// Code with a `<script>` or a `<style>` block and markup beside it has no `<template>`, so the
// markup is the template. Each finding is where it is in the code as it was given.
test('markup beside a script block is checked as the template, and so is the script kept', async () => {
  const cwd = await application({})
  const code = '<script setup lang="ts">\nconst open: boolean = true\n</script>\n\n<div>\n  <button v-if="open">Betal</button>\n</div>'
  const result = await check({ cwd, code })
  expect(places(result.findings)).toEqual(['<snippet>:6:3 no-raw-element'])
  expect(result.findings[0]).toMatchObject({ endLine: 6, endColumn: 23 })
  // The script is still a script: a syntax error in it is found, where it is.
  const broken = await check({ cwd, code: '<script setup lang="ts">\nconst = 1\n</script>\n<button>Betal</button>' })
  expect(places(broken.findings)).toEqual(['<snippet>:2:6 check-error'])
  expect(broken.findings[0]?.found).toMatch(/^Parsing error: /)
})

test('markup before a style block is checked as the template, and the style block as styles', async () => {
  const cwd = await application({})
  const code = '<button>Betal</button>\n<style scoped>\n.a { color: #fff; }\n</style>'
  const result = await check({ cwd, code })
  expect(places(result.findings)).toEqual(['<snippet>:1:1 no-raw-element', '<snippet>:3:13 no-hardcoded-color'])
  expect(result.findings[0]).toMatchObject({ endLine: 1, endColumn: 9 })
  expect(result.findings[1]).toMatchObject({ endLine: 3, endColumn: 17 })
})

test('markup around and between blocks is all checked, each finding where it is', async () => {
  const cwd = await application({})
  const code = [
    '<button>Først</button>',
    '<style>.a { padding: 4px; }</style><input type="text">',
    '<script setup lang="ts">',
    'const a = 1',
    '</script>',
    '  <p style="color: #fff">Sist</p>',
  ].join('\r\n')
  expect(places((await check({ cwd, code })).findings)).toEqual([
    '<snippet>:1:1 no-raw-element',
    '<snippet>:2:22 no-hardcoded-size',
    '<snippet>:2:36 no-raw-element',
    '<snippet>:6:20 no-hardcoded-color',
  ])
})

test('a syntax error in markup beside a block is placed in the code as it was given', async () => {
  const cwd = await application({})
  const result = await check({ cwd, code: '<style>\n.a { margin: 0; }\n</style>\n<div>\n  <button>x</button>\n</span>' })
  expect(places(result.findings)).toEqual(['<snippet>:5:3 no-raw-element', '<snippet>:6:1 check-error'])
})

// With a `<template>` at its top the code is a file, and only what is in the block is its template.
// Markup beside it would go unchecked, so it is said, where it is, and the rest is still checked.
test('markup beside a `<template>` block is a `check-error` that says to move it inside', async () => {
  const cwd = await application({})
  const code = '<template>\n  <button>Betal</button>\n</template>\n<button>Avbryt</button>\n\n  <VdAlert />\n<style>\n.a { color: #fff; }\n</style>\n'
  const { findings, filesChecked } = await check({ cwd, code })
  expect(filesChecked).toBe(1)
  expect(places(findings)).toEqual([
    '<snippet>:2:3 no-raw-element',
    '<snippet>:4:1 check-error',
    '<snippet>:6:3 check-error',
    '<snippet>:8:13 no-hardcoded-color',
  ])
  expect(findings[1]).toMatchObject({
    endLine: 4,
    endColumn: 9,
    found: 'Cannot check `<button>`: it is beside the `<template>` block, and markup is checked only inside it. Move it inside the `<template>`.',
  })
  expect(findings[2]?.found).toMatch(/^Cannot check `<VdAlert>`: it is beside the `<template>` block/)
})

test('a script and a style block beside a `<template>` block are not markup beside it', async () => {
  const cwd = await application({})
  expect(await check({ cwd, code: CLEAN })).toEqual({ findings: [], filesChecked: 1 })
})

// A file is not a snippet: an element at its top that is not one of the three blocks is a custom block.
test('a custom block in a file is not markup beside the template', async () => {
  const cwd = await application({ 'app.vue': '<template>\n  <VdButton>Betal</VdButton>\n</template>\n<docs>\n<button>Et eksempel</button>\n</docs>\n' })
  expect(await check({ cwd })).toEqual({ findings: [], filesChecked: 1 })
})

test('the registry and the tokens to check against can be given', async () => {
  const cwd = await application({ 'app.vue': BAD })
  const registry = loadRegistry()
  const tokens = loadTokens()
  // A registry in which nothing replaces `<button>`, and tokens without the spacing of 4px.
  const withoutButton = { ...registry, components: registry.components.filter((component) => component.name !== 'VdButton') }
  const withoutXs = tokens.filter((token) => token.name !== 'space-xs')
  const given = await check({ cwd, registry: withoutButton, tokens: withoutXs })
  expect(places(given.findings)).toEqual(['app.vue:7:12 no-hardcoded-size'])
  expect(given.findings[0]?.instead).toBe('`var(--vd-space-2xs)` (2px) or `var(--vd-space-s)` (8px).')
  const code = await check({ cwd, code: BAD, registry: withoutButton, tokens: withoutXs })
  expect(code.findings.map((finding) => finding.instead)).toEqual(given.findings.map((finding) => finding.instead))
  // Without them it is the registry of the build and the tokens of the tokens package, as before.
  const own = await check({ cwd })
  expect(places(own.findings)).toEqual(['app.vue:2:3 no-raw-element', 'app.vue:7:12 no-hardcoded-size'])
  expect(own.findings[1]?.instead).toBe('`var(--vd-space-xs)` (4px) or `var(--vd-space-2xs)` (2px).')
  expect(await check({ cwd, registry, tokens })).toEqual(own)
})

test('the version that is warned about is the version of the registry that is given', async () => {
  const cwd = await application({
    'app.vue': CLEAN,
    'node_modules/@varde/vue/package.json': JSON.stringify({ name: '@varde/vue', version: '99.0.0' }),
  })
  const registry = loadRegistry()
  const newer = { ...registry, package: { ...registry.package, version: '99.0.0' } }
  expect(await check({ cwd, registry: newer })).toEqual({ findings: [], filesChecked: 1 })
  expect((await check({ cwd, registry: { ...newer, package: { ...newer.package, version: '98.0.0' } } })).warning).toContain('@varde/vue 98.0.0 and 99.0.0')
})

test('a syntax error in the template is a `check-error` that names it, and the rest is still checked', async () => {
  const cwd = await application({ 'app.vue': '<template>\n  <div>\n    <button>x</button>\n  </span>\n</template>\n' })
  const result = await check({ cwd })
  expect(places(result.findings)).toEqual(['app.vue:3:5 no-raw-element', 'app.vue:4:3 check-error'])
  expect(result.findings[1]?.found).toBe('Cannot check this template: it has a syntax error (x-invalid-end-tag).')
})

test('a syntax error in an expression of the template is a `check-error`', async () => {
  const cwd = await application({ 'app.vue': '<template>\n  <p>{{ a b }}</p>\n</template>\n' })
  const result = await check({ cwd })
  expect(places(result.findings)).toEqual(['app.vue:2:11 check-error'])
  expect(result.findings[0]?.found).toBe("Cannot check this template: it has a syntax error (',' expected).")
})

test('an element that closes itself is not a syntax error', async () => {
  const cwd = await application({ 'app.vue': '<template>\n  <div />\n</template>\n' })
  expect((await check({ cwd })).findings).toEqual([])
})

test('a syntax error in the script is a `check-error` in the words of the parser', async () => {
  const cwd = await application({ 'app.vue': '<script setup lang="ts">\nconst a = = 1\n</script>\n' })
  const result = await check({ cwd })
  expect(places(result.findings)).toEqual(['app.vue:2:10 check-error'])
  expect(result.findings[0]).toMatchObject({ found: 'Parsing error: Expression expected.', endLine: 2, endColumn: 10 })
})

test('a style language the guardrails do not read is a `check-error` that names it, and the rest is still checked', async () => {
  const cwd = await application({
    'app.vue': '<template>\n  <button>x</button>\n</template>\n\n<style lang="less">\n.a { color: @brand; }\n</style>\n',
  })
  const result = await check({ cwd })
  expect(places(result.findings)).toEqual(['app.vue:2:3 no-raw-element', 'app.vue:5:1 check-error'])
  expect(result.findings[1]).toMatchObject({
    found: 'Cannot check this style block: `lang="less"` is not a language the guardrails read. They read CSS and SCSS.',
    endLine: 5,
    endColumn: 20,
  })
})

test('a style block that cannot be parsed is a `check-error`', async () => {
  const cwd = await application({ 'app.vue': '<template>\n  <div />\n</template>\n\n<style>\n.a { color: red;\n</style>\n' })
  const result = await check({ cwd })
  expect(places(result.findings)).toEqual(['app.vue:5:1 check-error'])
  expect(result.findings[0]?.found).toMatch(/^Cannot check this style block: it could not be parsed \(.+\)\.$/)
})

test('the ESLint configuration of the application changes nothing', async () => {
  const files = { 'app.vue': BAD, 'pages/clean.vue': CLEAN }
  const plain = await check({ cwd: await application(files) })
  const configured = await check({
    cwd: await application({
      ...files,
      'eslint.config.js':
        'export default [{ ignores: ["**/*.vue"] }, { files: ["**/*"], rules: { "no-undef": "error", "varde/no-raw-element": "off", "no-restricted-syntax": ["error", "Program"] } }]\n',
      '.eslintignore': '*.vue\n',
    }),
  })
  expect(configured).toEqual(plain)
  expect(plain.findings).toHaveLength(2)
})

test('a comment in the file cannot turn a guardrail off', async () => {
  const cwd = await application({
    'app.vue': '<script setup lang="ts">\n/* eslint-disable */\nconst a = 1\n</script>\n\n<template>\n  <!-- eslint-disable -->\n  <button>{{ a }}</button>\n</template>\n',
  })
  expect(places((await check({ cwd })).findings)).toEqual(['app.vue:8:3 no-raw-element'])
})

test('the warning says when another version of the components is installed than the registry describes', async () => {
  const cwd = await application({
    'app.vue': CLEAN,
    'node_modules/@varde/vue/package.json': JSON.stringify({ name: '@varde/vue', version: '99.0.0' }),
  })
  const result = await check({ cwd })
  expect(result.warning).toContain('99.0.0 is installed')
  expect((await check({ cwd, code: CLEAN })).warning).toBe(result.warning)
})

// The same guardrails, for an application that runs them in its own ESLint.
test('the entry `@varde/agent/eslint` is the plugin, made from the built registry and the tokens', () => {
  expect(Object.keys(varde.rules ?? {}).sort()).toEqual([
    'no-hardcoded-color',
    'no-hardcoded-size',
    'no-raw-element',
    'no-style-override',
    'no-unknown-token',
  ])
  expect(varde.configs?.recommended).toMatchObject({ files: ['**/*.vue'], plugins: { varde } })
})
