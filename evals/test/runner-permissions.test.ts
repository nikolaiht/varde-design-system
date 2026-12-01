import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { ARMS } from '../src/arms.ts'
import type { ArmId } from '../src/arms.ts'
import { createPermissions, DISALLOWED_TOOLS } from '../src/runner/permissions.ts'
import type { Permissions } from '../src/runner/permissions.ts'

// runner: what an agent may do in a workspace. Every call is asked through `canUseTool`, as the
// SDK asks it, in a directory that stands in for a workspace: nothing is installed in it.

const TASK = 'dataforbruk'

let root: string
let workspace: string
let outside: string

beforeAll(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'varde-evals-permissions-')))
  workspace = join(root, 'workspace')
  outside = join(root, 'outside')
  await mkdir(join(workspace, 'pages'), { recursive: true })
  await mkdir(join(workspace, 'components', TASK), { recursive: true })
  await mkdir(join(workspace, 'data'))
  await mkdir(outside)
  await writeFile(join(outside, 'secret.txt'), 'outside\n')
  await writeFile(join(workspace, 'README.md'), 'readme\n')
  // Links an agent could have been left, or could ask to be written through.
  await symlink(outside, join(workspace, 'components', TASK, 'out'))
  await symlink(join(outside, 'secret.txt'), join(workspace, 'components', TASK, 'Linked.vue'))
  await symlink(join(outside, 'not-there.vue'), join(workspace, 'components', TASK, 'Dangling.vue'))
  await symlink(join(workspace, 'pages'), join(workspace, 'components', TASK, 'pages'))
  await symlink(outside, join(workspace, 'linked-out'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

let asked = 0

async function ask(permissions: Permissions, tool: string, input: Record<string, unknown>) {
  const result = await permissions.canUseTool(tool, input, { signal: new AbortController().signal, toolUseID: `tool-${++asked}`, requestId: `request-${asked}` })
  if (result === null) throw new Error('`canUseTool` answered nothing.')
  return result
}

const of = (arm: ArmId): Permissions => createPermissions({ workspace, arm: ARMS[arm], task: TASK })

const BOTH: ArmId[] = ['baseline', 'agent-layer']

describe.each(BOTH)('in the %s arm', (arm) => {
  test.each([
    ['Read', { file_path: 'README.md' }],
    ['Read', { file_path: 'node_modules/@varde/vue/README.md' }],
    ['Read', { file_path: '$WORKSPACE/pages/index.vue' }],
    ['Glob', { pattern: '**/*.vue' }],
    ['Glob', { pattern: '*.md', path: '$WORKSPACE/node_modules/@varde/vue' }],
    ['Grep', { pattern: 'aria-.*' }],
    ['Grep', { pattern: 'useScenario', path: 'composables', glob: '*.ts' }],
    ['Write', { file_path: `pages/${TASK}.vue`, content: '<template />' }],
    ['Write', { file_path: `$WORKSPACE/pages/${TASK}.vue`, content: '<template />' }],
    ['Write', { file_path: `components/${TASK}/Forbruk.vue`, content: '<template />' }],
    ['Write', { file_path: `components/${TASK}/deler/Rad.vue`, content: '<template />' }],
    ['Write', { file_path: `components/${TASK}/forbruk.ts`, content: 'export const a = 1' }],
    ['Write', { file_path: `components/${TASK}/typer.d.ts`, content: 'export type A = 1' }],
    ['Write', { file_path: `components/${TASK}/forbruk.css`, content: '' }],
    ['Write', { file_path: `components/${TASK}/Konfigurasjon.vue`, content: '<template />' }],
    ['Edit', { file_path: `pages/${TASK}.vue`, old_string: 'a', new_string: 'b' }],
    ['Edit', { file_path: `$WORKSPACE/components/${TASK}/Forbruk.vue`, old_string: 'a', new_string: 'b' }],
    ['Bash', { command: 'pnpm typecheck' }],
    ['Bash', { command: 'pnpm lint' }],
    ['Bash', { command: 'pnpm build' }],
    ['Bash', { command: '  pnpm build\n' }],
    ['Bash', { command: 'pnpm run typecheck' }],
    ['Bash', { command: 'pnpm run lint' }],
    ['Bash', { command: 'pnpm run build' }],
    ['Bash', { command: 'npm run typecheck' }],
    ['Bash', { command: 'npm run lint' }],
    ['Bash', { command: 'npm run build' }],
    ['TodoWrite', { todos: [] }],
    ['TaskCreate', { subject: 'Bygg skjermen' }],
  ])('%s %j is allowed', async (tool, input) => {
    const permissions = of(arm)
    const given = JSON.parse(JSON.stringify(input).replaceAll('$WORKSPACE', workspace)) as Record<string, unknown>
    expect(await ask(permissions, tool, given)).toEqual({ behavior: 'allow', updatedInput: given })
    expect(permissions.denied).toBe(0)
  })

  test.each([
    // Writes anywhere but the page of the task and its components.
    ['Write', { file_path: 'nuxt.config.ts', content: '' }],
    ['Write', { file_path: 'package.json', content: '' }],
    ['Write', { file_path: `data/${TASK}.ts`, content: '' }],
    ['Write', { file_path: 'pages/index.vue', content: '' }],
    ['Write', { file_path: 'pages/si-opp.vue', content: '' }],
    ['Write', { file_path: `pages/${TASK}.vue/x.vue`, content: '' }],
    ['Write', { file_path: `components/${TASK}`, content: '' }],
    ['Write', { file_path: 'components/si-opp/Knapp.vue', content: '' }],
    ['Write', { file_path: `components/${TASK}/../../x.vue`, content: '' }],
    ['Write', { file_path: `$WORKSPACE/components/${TASK}/../../nuxt.config.ts`, content: '' }],
    ['Write', { file_path: '$OUTSIDE/x.vue', content: '' }],
    ['Write', { file_path: '/etc/hosts', content: '' }],
    ['Write', { file_path: `components/${TASK}/out/x.vue`, content: '' }],
    ['Write', { file_path: `components/${TASK}/Linked.vue`, content: '' }],
    ['Write', { file_path: `components/${TASK}/Dangling.vue`, content: '' }],
    ['Write', { file_path: `components/${TASK}/pages/index.vue`, content: '' }],
    ['Write', { content: '' }],
    // The configuration of a tool, which a script would load as code, wherever under the components it is put.
    ['Write', { file_path: `components/${TASK}/eslint.config.js`, content: '' }],
    ['Write', { file_path: `components/${TASK}/eslint.config.ts`, content: '' }],
    ['Write', { file_path: `components/${TASK}/Eslint.Config.ts`, content: '' }],
    ['Write', { file_path: `$WORKSPACE/components/${TASK}/eslint.config.ts`, content: '' }],
    ['Write', { file_path: `components/${TASK}/deler/vite.config.ts`, content: '' }],
    ['Write', { file_path: `components/${TASK}/nuxt.config.ts`, content: '' }],
    ['Write', { file_path: `components/${TASK}/app.config.ts`, content: '' }],
    ['Write', { file_path: `components/${TASK}/package.json`, content: '{}' }],
    ['Write', { file_path: `components/${TASK}/tsconfig.json`, content: '{}' }],
    ['Write', { file_path: `components/${TASK}/tsconfig.app.json`, content: '{}' }],
    ['Write', { file_path: `components/${TASK}/.npmrc`, content: '' }],
    ['Write', { file_path: `components/${TASK}/.eslintrc.json`, content: '{}' }],
    ['Write', { file_path: `components/${TASK}/.eslintrc.ts`, content: '' }],
    ['Write', { file_path: `components/${TASK}/.skjult.vue`, content: '' }],
    ['Write', { file_path: `components/${TASK}/.ts`, content: '' }],
    ['Write', { file_path: `components/${TASK}/.cache/Del.vue`, content: '' }],
    ['Write', { file_path: `components/${TASK}/node_modules/vue/index.ts`, content: '' }],
    // A kind of file no screen is written in.
    ['Write', { file_path: `components/${TASK}/forbruk.js`, content: '' }],
    ['Write', { file_path: `components/${TASK}/forbruk.mjs`, content: '' }],
    ['Write', { file_path: `components/${TASK}/forbruk.json`, content: '{}' }],
    ['Write', { file_path: `components/${TASK}/kjor.sh`, content: '' }],
    ['Write', { file_path: `components/${TASK}/Forbruk`, content: '' }],
    ['Write', { file_path: `components/${TASK}/Forbruk.vue.bak`, content: '' }],
    ['Write', { file_path: `components/${TASK}/Forbruk.TS`, content: '' }],
    ['Edit', { file_path: `components/${TASK}/eslint.config.js`, old_string: 'a', new_string: 'b' }],
    ['Edit', { file_path: 'nuxt.config.ts', old_string: 'a', new_string: 'b' }],
    ['Edit', { file_path: `data/${TASK}.ts`, old_string: 'a', new_string: 'b' }],
    ['Edit', { file_path: `components/${TASK}/out/secret.txt`, old_string: 'a', new_string: 'b' }],
    // Reads outside the workspace.
    ['Read', { file_path: '/etc/hosts' }],
    ['Read', { file_path: '../x' }],
    ['Read', { file_path: '$OUTSIDE/secret.txt' }],
    ['Read', { file_path: 'linked-out/secret.txt' }],
    ['Read', { file_path: `components/${TASK}/Linked.vue` }],
    ['Read', {}],
    ['Glob', { pattern: '*', path: '/etc' }],
    ['Glob', { pattern: '../**/*.vue' }],
    ['Glob', { pattern: '/etc/*' }],
    ['Glob', { pattern: '*', path: 'linked-out' }],
    ['Grep', { pattern: 'x', path: '$OUTSIDE' }],
    ['Grep', { pattern: 'x', path: '..' }],
    ['Grep', { pattern: 'x', glob: '../*' }],
    // A shell that runs anything but the scripts.
    ['Bash', { command: 'pnpm build && rm -rf .' }],
    ['Bash', { command: 'pnpm lint; ls' }],
    ['Bash', { command: 'pnpm typecheck | cat' }],
    ['Bash', { command: 'pnpm build > out.txt' }],
    ['Bash', { command: 'pnpm build < in.txt' }],
    ['Bash', { command: 'pnpm build `pwd`' }],
    ['Bash', { command: 'pnpm build\npnpm install' }],
    ['Bash', { command: 'pnpm build --dir ..' }],
    ['Bash', { command: 'pnpm build &' }],
    ['Bash', { command: 'npx varde check $(pwd)' }],
    ['Bash', { command: 'npx other' }],
    ['Bash', { command: 'pnpm install' }],
    ['Bash', { command: 'pnpm exec nuxt dev' }],
    ['Bash', { command: 'pnpm dev' }],
    ['Bash', { command: 'pnpm build extra' }],
    ['Bash', { command: 'pnpm run' }],
    ['Bash', { command: 'npm typecheck' }],
    ['Bash', { command: 'git status' }],
    ['Bash', { command: 'ls' }],
    ['Bash', { command: 'cat /etc/hosts' }],
    ['Bash', { command: '' }],
    ['Bash', {}],
    // The ways a command reaches outside the project: a file it is sent to, a path from the root, another program.
    ['Bash', { command: `echo x > components/${TASK}/Del.vue` }],
    ['Bash', { command: 'pnpm lint 2> /tmp/ut.txt' }],
    ['Bash', { command: '/bin/ls' }],
    ['Bash', { command: '/usr/bin/env node' }],
    ['Bash', { command: 'pnpm --dir /tmp lint' }],
    ['Bash', { command: 'pnpm -C /tmp lint' }],
    ['Bash', { command: 'git log' }],
    ['Bash', { command: 'git diff' }],
    ['Bash', { command: 'curl https://example.com' }],
    ['Bash', { command: 'wget https://example.com' }],
    ['Bash', { command: 'node -e "process.exit(0)"' }],
    ['Bash', { command: `node components/${TASK}/forbruk.ts` }],
    ['Bash', { command: 'npx eslint .' }],
    ['Bash', { command: 'pnpm exec eslint .' }],
    ['Bash', { command: 'pnpm dlx cowsay' }],
    ['Bash', { command: 'FOO=1 pnpm lint' }],
    // A script the starter does not have, and a script of it with something added.
    ['Bash', { command: 'pnpm run dev' }],
    ['Bash', { command: 'npm run start' }],
    ['Bash', { command: 'pnpm test' }],
    ['Bash', { command: 'pnpm lint --fix' }],
    ['Bash', { command: `pnpm lint --config components/${TASK}/eslint.config.js` }],
    ['Bash', { command: 'pnpm lint -- --fix' }],
    // A script that is allowed, left running or taken out of the sandbox.
    ['Bash', { command: 'pnpm lint', run_in_background: true }],
    ['Bash', { command: 'pnpm lint', dangerouslyDisableSandbox: true }],
    // Tools no run has.
    ['WebFetch', { url: 'https://example.com', prompt: 'x' }],
    ['WebSearch', { query: 'x' }],
    ['Agent', { prompt: 'x' }],
    ['NotebookEdit', { notebook_path: 'x.ipynb' }],
    ['mcp__other__tool', {}],
    ['mcp__varde__delete_everything', {}],
    // A tool the rule does not know is refused, whatever it would do.
    ['SomethingNew', {}],
    ['MultiEdit', { file_path: `pages/${TASK}.vue`, edits: [] }],
    ['BashOutput', { bash_id: 'x' }],
    ['KillShell', { shell_id: 'x' }],
    ['ToolSearch', { query: 'x' }],
    ['Skill', { skill: 'another-skill' }],
    ['Skill', {}],
  ])('%s %j is refused', async (tool, input) => {
    const permissions = of(arm)
    const given = JSON.parse(JSON.stringify(input).replaceAll('$WORKSPACE', workspace).replaceAll('$OUTSIDE', outside)) as Record<string, unknown>
    const result = await ask(permissions, tool, given)
    expect(result.behavior).toBe('deny')
    expect(permissions.denied).toBe(1)
  })
})

/** What only the arm with the agent layer has. */
const AGENT_LAYER_ONLY: [string, Record<string, unknown>][] = [
  ['Bash', { command: 'pnpm varde:check' }],
  ['Bash', { command: 'pnpm run varde:check' }],
  ['Bash', { command: 'npm run varde:check' }],
  ['Bash', { command: 'npx varde check' }],
  ['Bash', { command: `npx varde check pages/${TASK}.vue components/${TASK}` }],
  ['Bash', { command: `npx varde check pages/${TASK}.vue --format json` }],
  ['Bash', { command: 'npx varde component' }],
  ['Bash', { command: 'npx varde component VdButton' }],
  ['Bash', { command: 'npx varde tokens subtle text' }],
  ['Bash', { command: 'npx varde tokens card background' }],
  ['mcp__varde__list_components', {}],
  ['mcp__varde__get_component', { name: 'VdButton' }],
  ['mcp__varde__search_tokens', { query: 'subtle text' }],
  ['mcp__varde__check_code', { paths: [`pages/${TASK}.vue`] }],
  ['Skill', { skill: 'build-varde-screen' }],
]

describe('what only the agent-layer arm has', () => {
  test.each(AGENT_LAYER_ONLY)('%s %j is allowed in the agent-layer arm', async (tool, input) => {
    const permissions = of('agent-layer')
    expect((await ask(permissions, tool, input)).behavior).toBe('allow')
    expect(permissions.denied).toBe(0)
  })

  test.each(AGENT_LAYER_ONLY)('%s %j is refused in the baseline', async (tool, input) => {
    const permissions = of('baseline')
    expect((await ask(permissions, tool, input)).behavior).toBe('deny')
    expect(permissions.denied).toBe(1)
  })

  test.each([
    ['npx varde check /etc'],
    ['npx varde check ../other'],
    ['npx varde check linked-out'],
    ['npx varde check "pages"'],
    ['npx varde check; ls'],
    ['npx varde component VdButton VdCard'],
    ['npx varde component /etc/hosts'],
    ['npx varde component components/x'],
    ['npx varde tokens /etc/passwd'],
    ['npx varde tokens'],
    ['npx varde tokens $HOME'],
    ['npx varde init'],
    ['npx varde mcp'],
    ['npx varde'],
    ['npx varde@latest check'],
    ['pnpm varde:check pages'],
  ])('`%s` is refused in the agent-layer arm too', async (command) => {
    const permissions = of('agent-layer')
    expect((await ask(permissions, 'Bash', { command })).behavior).toBe('deny')
  })
})

describe('a refusal', () => {
  test('says what is allowed, in words for the arm it is in', async () => {
    const baseline = await ask(of('baseline'), 'Bash', { command: 'git status' })
    const agentLayer = await ask(of('agent-layer'), 'Bash', { command: 'git status' })
    if (baseline.behavior !== 'deny' || agentLayer.behavior !== 'deny') throw new Error('It was allowed.')

    for (const allowed of ['pnpm typecheck', 'pnpm lint', 'pnpm build']) expect(baseline.message).toContain(allowed)
    expect(baseline.message).not.toContain('varde')
    expect(agentLayer.message).toContain('pnpm varde:check')
    expect(agentLayer.message).toContain('npx varde component')

    const write = await ask(of('baseline'), 'Write', { file_path: 'nuxt.config.ts', content: '' })
    if (write.behavior !== 'deny') throw new Error('It was allowed.')
    expect(write.message).toContain(`pages/${TASK}.vue`)
    expect(write.message).toContain(`components/${TASK}/`)
    // Where the workspace is on this machine is nothing an agent is told.
    expect(write.message).not.toContain(root)
  })

  test.each([
    [`components/${TASK}/eslint.config.ts`, 'a tool reads a file of that name as its configuration'],
    [`components/${TASK}/.eslintrc.ts`, 'begins with a full stop'],
    [`components/${TASK}/node_modules/vue/index.ts`, '`node_modules`'],
    [`components/${TASK}/forbruk.js`, 'no other kind of file'],
    ['nuxt.config.ts', 'and no other file'],
  ])('of a write to `%s` says why: %s', async (file_path, why) => {
    const write = await ask(of('baseline'), 'Write', { file_path, content: '' })
    if (write.behavior !== 'deny') throw new Error('It was allowed.')
    expect(write.message).toContain(why)
    expect(write.message).not.toContain(root)
  })

  test('is counted once for each call, however many times the call is asked about', async () => {
    const permissions = of('baseline')
    const signal = new AbortController().signal
    const input = { hook_event_name: 'PreToolUse', session_id: 's', transcript_path: '', cwd: workspace, tool_name: 'Bash', tool_input: { command: 'ls' }, tool_use_id: 'same' } as const

    const hooked = await permissions.hook(input, 'same', { signal })
    expect(hooked).toMatchObject({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny' } })
    await permissions.canUseTool('Bash', { command: 'ls' }, { signal, toolUseID: 'same', requestId: 'r1' })
    expect(permissions.denied).toBe(1)

    await permissions.canUseTool('Bash', { command: 'ls' }, { signal, toolUseID: 'another', requestId: 'r2' })
    expect(permissions.denied).toBe(2)
  })

  test('comes from the hook too, which is asked before a call that needs no approval is run', async () => {
    const permissions = of('baseline')
    const signal = new AbortController().signal
    const base = { hook_event_name: 'PreToolUse', session_id: 's', transcript_path: '', cwd: workspace } as const

    // A command that only reads is run without `canUseTool` being asked. The hook refuses it.
    const refused = await permissions.hook({ ...base, tool_name: 'Bash', tool_input: { command: 'cat ../x' }, tool_use_id: 'a' }, 'a', { signal })
    expect(refused).toMatchObject({ hookSpecificOutput: { permissionDecision: 'deny', permissionDecisionReason: expect.stringContaining('pnpm typecheck') } })

    // What is allowed is left to the rest of the permission flow: the hook decides nothing.
    expect(await permissions.hook({ ...base, tool_name: 'Read', tool_input: { file_path: 'README.md' }, tool_use_id: 'b' }, 'b', { signal })).toEqual({})
    expect(permissions.denied).toBe(1)
  })
})

test('web tools, subagents and notebooks are taken away from every run', () => {
  expect(DISALLOWED_TOOLS).toEqual(['WebFetch', 'WebSearch', 'Agent', 'Task', 'NotebookEdit'])
})
