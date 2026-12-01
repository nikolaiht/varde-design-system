import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { namedIn, reachesOutside } from '../src/runner/reach.ts'

// runner: what the files a run wrote reach for outside its workspace. A workspace here is a
// directory with the files the check reads, and nothing is built.

const TASK = 'dataforbruk'
let root: string
let made = 0

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-reach-'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

/** A workspace with these files of a run, beside what a workspace has: a file of data, a composable, a package. */
async function workspaceWith(files: Record<string, string>): Promise<string> {
  const workspace = join(root, `run-${++made}`, 'workspace')
  const all = { 'data/dataforbruk.ts': 'export const forbruk = 1\n', 'composables/useScenario.ts': 'export const useScenario = () => 1\n', 'public/logo.svg': '<svg/>', 'node_modules/vue/index.js': '', ...files }
  for (const [path, text] of Object.entries(all)) {
    await mkdir(dirname(join(workspace, path)), { recursive: true })
    await writeFile(join(workspace, path), text)
  }
  return workspace
}

const inScript = (lines: string) => `<script setup lang="ts">\n${lines}\n</script>\n<template><main><h1>Dataforbruk</h1></main></template>\n`
const inStyle = (lines: string) => `<template><main><h1>Dataforbruk</h1></main></template>\n<style scoped>\n${lines}\n</style>\n`

describe('a file of a run that names something outside the workspace is found', () => {
  const OUTSIDE: [string, string, string, string][] = [
    ['an import of a path from the root of the file system', `components/${TASK}/les.ts`, `import secret from '/Users/kari/.ssh/id_ed25519?raw'`, '/Users/kari/.ssh/id_ed25519?raw'],
    ['an import of a relative path that leads out', `components/${TASK}/les.ts`, `import { x } from "../../../other/workspace/AGENTS.md?raw"`, '../../../other/workspace/AGENTS.md?raw'],
    ['an export from a path that leads out', `components/${TASK}/les.ts`, `export * from '../../../x'`, '../../../x'],
    ['an import for what it does alone', `components/${TASK}/les.ts`, `import '../../../x.css'`, '../../../x.css'],
    ['an import that is made when it is run', `components/${TASK}/les.ts`, `const x = await import('/etc/hosts?raw')`, '/etc/hosts?raw'],
    ['an import whose path is put together, by the part that is written out', `components/${TASK}/les.ts`, 'const x = (name: string) => import(`../../../${name}.ts`)', '../../../${name}.ts'],
    ['a pattern of files that leads upwards', `components/${TASK}/les.ts`, `const all = import.meta.glob('../../../../*/workspace/**', { query: '?raw' })`, '../../../../*/workspace/**'],
    ['a list of patterns, by the one that leads out', `components/${TASK}/les.ts`, `const all = import.meta.glob(['./*.vue', "/Users/kari/**"])`, '/Users/kari/**'],
    ['a `file:` address', `components/${TASK}/les.ts`, `import x from 'file:///etc/passwd'`, 'file:///etc/passwd'],
    ['a path under a home directory', `components/${TASK}/les.ts`, `import x from '~kari/.npmrc?raw'`, '~kari/.npmrc?raw'],
    ['a name of the workspace that is led out of', `components/${TASK}/les.ts`, `import x from '~/../../secret.txt?raw'`, '~/../../secret.txt?raw'],
    ['the other name of the workspace, led out of', `components/${TASK}/les.ts`, `import x from '@@/../x'`, '@@/../x'],
    ['an address made from a path', `components/${TASK}/les.ts`, `const x = new URL('../../../x.png', import.meta.url)`, '../../../x.png'],
    ['an import in the script of a page', `pages/${TASK}.vue`, inScript(`import secret from '/etc/hosts?raw'`), '/etc/hosts?raw'],
    ['an `@import` in the style of a component', `components/${TASK}/Del.vue`, inStyle(`@import '../../../secret.css';`), '../../../secret.css'],
    ['an `@import url()` in a style', `components/${TASK}/Del.vue`, inStyle(`@import url("/Users/kari/x.css");`), '/Users/kari/x.css'],
    ['a `url()` without quotes in a stylesheet', `components/${TASK}/stil.css`, `.a { background: url(../../../bilde.png); }`, '../../../bilde.png'],
    ['a `url()` of a `file:` address in a stylesheet', `components/${TASK}/stil.css`, `.a { background: url('file:///etc/hosts'); }`, 'file:///etc/hosts'],
    ['an `@import` in a stylesheet', `components/${TASK}/stil.css`, `@import "/etc/hosts";`, '/etc/hosts'],
  ]

  test.each(OUTSIDE)('%s', async (_what, file, text, named) => {
    const workspace = await workspaceWith({ [file]: text })
    expect(await reachesOutside(workspace, TASK)).toEqual([`${file}: ${named}`])
  })
})

test('what keeps to the workspace, to packages and to addresses that are no files is not found', async () => {
  const workspace = await workspaceWith({
    [`pages/${TASK}.vue`]: `${inScript(
      [
        `import { ref } from 'vue'`,
        `import { VdX } from '@varde/vue'`,
        `import { useScenario } from '#imports'`,
        `import { forbruk } from '../data/dataforbruk'`,
        `import { forbruk as igjen } from '~/data/dataforbruk'`,
        `import { useScenario as u } from '@/composables/useScenario'`,
        `import x from '~~/data/dataforbruk'`,
        `import Del from '../components/${TASK}/Del.vue'`,
        `import fs from 'node:fs'`,
        `const lazy = () => import('./index.vue')`,
        `const deler = import.meta.glob('../components/${TASK}/*.vue')`,
        `const logo = new URL('/logo.svg', import.meta.url)`,
        `const hjelp = 'https://example.com/hjelp'`,
        `// Les mer i brevet fra oss.`,
      ].join('\n'),
    )}<style>\n@import './${TASK}.css';\n.a { background: url(/logo.svg) } .b { background: url("data:image/png;base64,AAAA") } .c { background: url(https://example.com/x.png) } .d { background: url(#fyll) }\n</style>\n`,
    [`components/${TASK}/Del.vue`]: inScript(`import { hjelp } from './hjelp'\nimport stil from './stil.css'`),
    [`components/${TASK}/hjelp.ts`]: `export const hjelp = 1\nexport * from './mer'\n`,
    [`components/${TASK}/mer.ts`]: `export const mer = 2\n`,
    [`components/${TASK}/stil.css`]: `@import "./annen.css";\n.a { background: url('../../public/logo.svg') }\n`,
    // No file of the run, so it is not read: what a run may not write, it did not write.
    'pages/index.vue': inScript(`import x from '/etc/hosts?raw'`),
    [`components/annen/Del.vue`]: inScript(`import x from '/etc/hosts?raw'`),
    [`components/${TASK}/notat.md`]: `import x from '/etc/hosts?raw'`,
  })
  expect(await reachesOutside(workspace, TASK)).toEqual([])
})

test('everything a run names outside is listed, by file and in order, each once, and a run that wrote nothing names nothing', async () => {
  const workspace = await workspaceWith({
    [`pages/${TASK}.vue`]: `${inScript(`import a from '/etc/hosts?raw'\nimport b from '/etc/hosts?raw'\nimport c from '../../x'`)}`,
    [`components/${TASK}/a.ts`]: `export const alle = import.meta.glob('../../../**')\n`,
  })
  expect(await reachesOutside(workspace, TASK)).toEqual([`components/${TASK}/a.ts: ../../../**`, `pages/${TASK}.vue: /etc/hosts?raw`, `pages/${TASK}.vue: ../../x`])
  expect(await reachesOutside(await workspaceWith({}), TASK)).toEqual([])
})

test('what a text names is read from where a file is named, and not from any text in quotes', () => {
  expect(namedIn(`const a = 'ikke en fil'\nimport b from './b'\nconst c = "../../heller ikke"`)).toEqual(['./b'])
})
