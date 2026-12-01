import { chmod, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { basename, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { ARMS } from '../src/arms.ts'
import type { ArmId } from '../src/arms.ts'
import { entryAfter, hashOfFiles } from '../src/freeze.ts'
import { EFFORT, MODEL as THE_MODEL } from '../src/runner/model.ts'
import { notReady, outcomeOf, preflight, PREFLIGHT_PROMPT, PROMPT_PREFIX, resumeRound, RUN_ENV, runOnce, runRound, scrub } from '../src/runner/index.ts'
import type { Harness } from '../src/runner/index.ts'
import { RUNS, toolsOfARun } from '../src/runner/env.ts'
import { DISALLOWED_TOOLS } from '../src/runner/permissions.ts'
import type { Snapshot } from '../src/snapshot.ts'
import { parseManifest, parseRunRecord, runDir, serializeManifest } from '../src/store.ts'
import type { Limits } from '../src/store.ts'
import { loadTask } from '../src/tasks.ts'
import { CLAUDE_CODE_VERSION, fakeQuery, init, MODEL, result, say, toolsWith } from './fake-query.ts'
import type { Call, Script, Step } from './fake-query.ts'

// runner: a run of an agent, from the options it is started with to what is stored of it. No
// agent is started and nothing is installed: `query` is a script, and a workspace is a directory
// with the few files the runner reads.

/** Made to look like a key. It is none. */
const KEY = 'sk-ant-api03-PLANTED-not-a-key-0123456789'
const SDK_VERSION = '0.3.332'
const LIMITS: Limits = { maxTurns: 40, maxMinutes: 20 }
const MCP_SERVER = { command: 'node', args: ['node_modules/@varde/agent/dist/cli.js', 'mcp'] }
const TODAY = /^\d{4}-\d{2}-\d{2}$/
/** Where the pnpm of a run would be. Nothing here runs pnpm. */
const COREPACK_HOME = '/nowhere/corepack'
const RUN_ENV_KEYS = Object.keys(RUN_ENV).sort()
const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]$/, '')

let root: string

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-runner-'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

beforeEach(() => {
  vi.stubEnv('ANTHROPIC_API_KEY', KEY)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

/** A directory that stands in for a workspace of an arm: what the runner reads of one, and nothing installed. */
async function fakeWorkspace(dir: string, arm: ArmId | 'scoring'): Promise<{ dir: string; hash: string }> {
  await mkdir(join(dir, 'pages'), { recursive: true })
  await writeFile(join(dir, 'README.md'), '# Varde Min side\n')
  await writeFile(join(dir, 'pages', 'index.vue'), '<template><p>Start</p></template>\n')
  if (arm === 'agent-layer') await writeFile(join(dir, '.mcp.json'), `${JSON.stringify({ mcpServers: { varde: MCP_SERVER } }, null, 2)}\n`)
  return { dir, hash: `hash-of-${arm}` }
}

let made = 0

async function workspaceOf(arm: ArmId): Promise<string> {
  return (await fakeWorkspace(join(root, `workspace-${++made}`), arm)).dir
}

const armOf = (call: Call): ArmId => (Object.keys(call.options.mcpServers ?? {}).length > 0 ? 'agent-layer' : 'baseline')

/** Every file under a directory, as a path from it with forward slashes. */
async function filesIn(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort()
}

describe('outcomeOf', () => {
  const ran = { threw: false, timedOut: false, modelRequested: MODEL, modelsReported: [MODEL], modelsThatWorked: [MODEL], modelTurns: 3, endedInRefusal: false, armMismatch: false, didNotEnd: false }
  const ended = (subtype: string, with_: { is_error?: boolean; stop_reason?: string | null } = {}) => ({ subtype, is_error: with_.is_error ?? subtype !== 'success', stop_reason: with_.stop_reason ?? null })

  test.each([
    ['the result is a success', { ...ran, result: ended('success', { stop_reason: 'end_turn' }) }, 'completed'],
    ['the turns ran out', { ...ran, result: ended('error_max_turns') }, 'capped'],
    ['the cost reached its cap', { ...ran, result: ended('error_max_budget_usd') }, 'capped'],
    ['the time ran out and `query` threw', { ...ran, threw: true, timedOut: true }, 'capped'],
    ['the time ran out and `query` ended without a result', { ...ran, timedOut: true }, 'capped'],
    ['the model declined', { ...ran, result: ended('success', { stop_reason: 'refusal' }) }, 'refused'],
    ['the model declined and the result is an error', { ...ran, result: ended('error_during_execution', { stop_reason: 'refusal' }) }, 'refused'],
    ['the result is a success that is an error', { ...ran, result: ended('success', { is_error: true }) }, 'infra_error'],
    ['the run failed while it ran', { ...ran, result: ended('error_during_execution') }, 'infra_error'],
    ['the result is of a kind no run of the eval ends in', { ...ran, result: ended('error_max_structured_output_retries') }, 'infra_error'],
    ['there is no result', { ...ran }, 'infra_error'],
    ['`query` threw', { ...ran, threw: true }, 'infra_error'],
    ['`query` threw after a result', { ...ran, threw: true, result: ended('success') }, 'infra_error'],
    ['a message is from another model', { ...ran, modelsReported: [MODEL, 'claude-other-1'], result: ended('success') }, 'infra_error'],
    ['every message is from another model', { ...ran, modelsReported: ['claude-other-1'], result: ended('error_max_turns') }, 'infra_error'],
    ['another model answered and the time ran out', { ...ran, modelsReported: ['claude-other-1'], timedOut: true }, 'infra_error'],
    ['no model said anything and the result is a success', { ...ran, modelsReported: [], result: ended('success') }, 'completed'],
    ['the model answered under its name with a date', { ...ran, modelsReported: [`${MODEL}-20261101`], result: ended('success') }, 'completed'],
    ['the name of the model is followed by something that is no date', { ...ran, modelsReported: [`${MODEL}-latest`], result: ended('success') }, 'infra_error'],
    ['the name of the model is the start of another name', { ...ran, modelsReported: [`${MODEL}0-20261101`], result: ended('success') }, 'infra_error'],
    // A run that ran out of time before the model had answered once waited, and did not work.
    ['the time ran out before the model had answered once', { ...ran, modelsReported: [], modelTurns: 0, timedOut: true }, 'infra_error'],
    ['the time ran out before the model had answered once, and `query` threw', { ...ran, modelsReported: [], modelTurns: 0, timedOut: true, threw: true }, 'infra_error'],
    ['the time ran out after one answer of the model', { ...ran, modelTurns: 1, timedOut: true, threw: true }, 'capped'],
    // A refusal is a refusal, whichever model wrote it and however the session ended after it.
    ['another model declined, after the model that was asked for', { ...ran, modelsReported: [MODEL, 'claude-other-1'], result: ended('success', { stop_reason: 'refusal' }) }, 'refused'],
    ['the model declined, no other was asked, and there is no result', { ...ran, endedInRefusal: true }, 'refused'],
    ['the model declined, no other was asked, and the session waited until its time ran out', { ...ran, endedInRefusal: true, timedOut: true, threw: true }, 'refused'],
    ['the model declined, no other was asked, and the result is an error', { ...ran, endedInRefusal: true, result: ended('error_during_execution') }, 'refused'],
    // A run another model did work in is no run of the eval, also when it ended in a refusal.
    ['another model did work and then declined', { ...ran, modelsReported: [MODEL, 'claude-other-1'], modelsThatWorked: ['claude-other-1'], result: ended('success', { stop_reason: 'refusal' }) }, 'infra_error'],
    ['another model did work, the model declined and no other was asked', { ...ran, modelsReported: [MODEL, 'claude-other-1'], modelsThatWorked: [MODEL, 'claude-other-1'], endedInRefusal: true }, 'infra_error'],
    // A session that did not end when it was told to.
    ['the time ran out and the session did not end', { ...ran, timedOut: true, didNotEnd: true }, 'infra_error'],
    // A session that was not one of its arm says nothing of the arm.
    ['the session was not one of its arm, and finished', { ...ran, armMismatch: true, result: ended('success', { stop_reason: 'end_turn' }) }, 'infra_error'],
    ['the session was not one of its arm, and declined', { ...ran, armMismatch: true, result: ended('success', { stop_reason: 'refusal' }) }, 'infra_error'],
  ] as const)('when %s, the run is `%s`', (_when, run, outcome) => {
    expect(outcomeOf(run)).toBe(outcome)
  })
})

describe('scrub', () => {
  const workspace = '/private/var/folders/ab/T/varde-evals-run-x1/workspace'
  const home = '/Users/kari'
  const secrets = { workspace, home, key: KEY }

  test('takes the workspace, the home directory, the temporary directory and the key out of every string, at any depth', async () => {
    const tmp = tmpdir()
    const realTmp = await realpath(tmp)
    const event = {
      type: 'user',
      cwd: workspace,
      message: {
        content: [
          { type: 'tool_result', content: `File created successfully at: ${workspace}/pages/smoke.vue` },
          { type: 'tool_result', content: [{ type: 'text', text: `storeDir: ${home}/Library/pnpm/store/v10\nvirtualStoreDir: ${workspace}/node_modules/.pnpm` }] },
          { type: 'text', text: `HOME=${join(tmp, 'varde-evals-run-x1', 'home')} and ${join(realTmp, 'other')} with ${KEY}` },
        ],
      },
      [`${workspace}/as-a-key`]: [`Authorization: Bearer ${KEY}`, 'x-api-key: sk-ant-oat01-another_one-xyz', 7, null, true],
    }

    const scrubbed = scrub(event, secrets)
    const text = JSON.stringify(scrubbed)

    for (const secret of [workspace, home, tmp, realTmp, KEY, 'sk-ant-', 'kari']) expect(text).not.toContain(secret)
    expect(scrubbed).toEqual({
      type: 'user',
      cwd: '<workspace>',
      message: {
        content: [
          { type: 'tool_result', content: 'File created successfully at: <workspace>/pages/smoke.vue' },
          { type: 'tool_result', content: [{ type: 'text', text: 'storeDir: <home>/Library/pnpm/store/v10\nvirtualStoreDir: <workspace>/node_modules/.pnpm' }] },
          { type: 'text', text: 'HOME=<tmp>/varde-evals-run-x1/home and <tmp>/other with <key>' },
        ],
      },
      '<workspace>/as-a-key': ['Authorization: Bearer <key>', 'x-api-key: <key>', 7, null, true],
    })
  })

  test('takes the name of the user out wherever it is a part of a path', () => {
    const scrubbed = scrub({ a: '/private/tmp/claude/kari/x', b: 'C:\\Users\\kari\\AppData', c: '/home/kari', d: 'Kari og karina har ikke noe med kari.txt å gjøre' }, secrets)
    expect(scrubbed).toEqual({ a: '/private/tmp/claude/<user>/x', b: 'C:\\Users\\<user>\\AppData', c: '/home/<user>', d: 'Kari og karina har ikke noe med kari.txt å gjøre' })
  })

  test('takes the workspace out in whichever way its path is written: as it was given, and as the file system resolves it', async () => {
    const given = await mkdtemp(join(tmpdir(), 'varde-evals-scrub-'))
    try {
      const real = await realpath(given)
      const scrubbed = scrub([`${given}/pages/x.vue`, `${real}/pages/x.vue`], { ...secrets, workspace: given })
      expect(scrubbed).toEqual(['<workspace>/pages/x.vue', '<workspace>/pages/x.vue'])
    } finally {
      await rm(given, { recursive: true, force: true })
    }
  })

  test('leaves what is not a string as it is, and changes nothing it is given', () => {
    const event = { n: 1, nothing: null, list: [true, 2.5], text: workspace }
    expect(scrub(event, secrets)).toEqual({ n: 1, nothing: null, list: [true, 2.5], text: '<workspace>' })
    expect(event.text).toBe(workspace)
  })

  test('scrubs with no key to look for, and still finds what looks like one', () => {
    expect(scrub('sk-ant-api03-abc_DEF-123 and more', { ...secrets, key: '' })).toBe('<key> and more')
  })
})

describe('runOnce', () => {
  const ENV = { PATH: '/usr/bin', HOME: '/nowhere/home', TMPDIR: '/nowhere/tmp', CLAUDE_CONFIG_DIR: '/nowhere/config', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', ANTHROPIC_API_KEY: KEY, COREPACK_HOME: '/nowhere/corepack' }
  /** A directory as it is written and as the file system resolves it. */
  const ways = async (path: string): Promise<string[]> => [...new Set([path, await realpath(path).catch(() => path)])]
  /** The installation of Node: the directory its `bin` is in. */
  const BRIEF = '# Varsler\n\nBygg skjermen med Varde designsystem.\n'

  async function run(arm: ArmId, script: Script, limits: Limits = LIMITS, abortGraceMs?: number) {
    const fake = fakeQuery(script)
    const workspace = await workspaceOf(arm)
    const ran = await runOnce({ query: fake.query, workspace, arm: ARMS[arm], task: await loadTask('smoke'), brief: BRIEF, model: MODEL, effort: 'medium', limits, env: ENV, ...(abortGraceMs === undefined ? {} : { abortGraceMs }) })
    return { ...ran, workspace, call: fake.calls[0]!, calls: fake.calls }
  }

  const finished: Script = (call) => [init(call), say('Jeg leser README først.'), result()]

  test.each([
    ['baseline', {}],
    ['agent-layer', { varde: { ...MCP_SERVER, alwaysLoad: true } }],
  ] as const)('starts the agent of the %s arm with the options of a run, and no other', async (arm, mcpServers) => {
    const { call, calls, workspace } = await run(arm, finished)

    expect(calls).toHaveLength(1)
    expect(call.options).toEqual({
      model: MODEL,
      effort: 'medium',
      systemPrompt: { type: 'preset', preset: 'claude_code' },
      cwd: workspace,
      settingSources: ['project'],
      strictMcpConfig: true,
      mcpServers,
      maxTurns: 40,
      abortController: expect.any(AbortController),
      env: ENV,
      allowedTools: [],
      disallowedTools: DISALLOWED_TOOLS,
      permissionMode: 'default',
      canUseTool: expect.any(Function),
      hooks: { PreToolUse: [{ hooks: [expect.any(Function)], onFailure: 'block' }] },
      // `Bash` in the sandbox of the operating system: no network, writes in the workspace, the home
      // and the temporary directory of the run only, nothing read of the home directory of the one
      // who runs the round or of the other runs, and no key. The same in both arms.
      sandbox: {
        enabled: true,
        failIfUnavailable: true,
        autoAllowBashIfSandboxed: false,
        allowUnsandboxedCommands: false,
        network: { allowedDomains: [], strictAllowlist: true },
        filesystem: {
          allowWrite: [...(await ways(workspace)), '/nowhere/home', '/nowhere/tmp'],
          denyRead: [...(await ways(homedir())), ...(await ways(RUNS)), REPOSITORY],
          allowRead: [...(await ways(workspace)), '/nowhere/home', '/nowhere/tmp', '/nowhere/corepack', ...(await Promise.all(toolsOfARun().read.map(ways))).flat()],
        },
        credentials: { envVars: [{ name: 'ANTHROPIC_API_KEY', mode: 'deny' }] },
      },
      // A session that is flagged is not moved to another model.
      settings: { switchModelsOnFlag: false },
    })
    // What a command may not read holds the home directory, and with it this repository.
    expect(relative(homedir(), REPOSITORY).startsWith('..')).toBe(false)
  })

  test('the model and the effort of the eval are one constant each, and a session that is given no effort is started with none', async () => {
    expect({ MODEL: THE_MODEL, EFFORT }).toEqual({ MODEL: 'claude-opus-5-5', EFFORT: 'medium' })

    const fake = fakeQuery(finished)
    const ran = await runOnce({ query: fake.query, workspace: await workspaceOf('baseline'), arm: ARMS.baseline, task: await loadTask('smoke'), brief: BRIEF, model: MODEL, limits: LIMITS, env: ENV })
    expect('effort' in fake.calls[0]!.options).toBe(false)
    expect('effort' in ran.record).toBe(false)
  })

  test('passes the cap on cost to the SDK when the limits have one', async () => {
    const { call } = await run('baseline', finished, { ...LIMITS, maxCostUsd: 4 })
    expect(call.options.maxBudgetUsd).toBe(4)
  })

  test('gives the agent the fixed sentence and the brief, and nothing else, in both arms', async () => {
    const baseline = await run('baseline', finished)
    const agentLayer = await run('agent-layer', finished)

    expect(PROMPT_PREFIX).toBe('Du jobber i en Nuxt-applikasjon. Bygg skjermen som er beskrevet under. Les README.md først.')
    expect(baseline.call.prompt).toBe(`${PROMPT_PREFIX}\n\n${BRIEF}`)
    expect(agentLayer.call.prompt).toBe(baseline.call.prompt)
  })

  test('records what the run reported of itself', async () => {
    const { record } = await run('baseline', (call) => [init(call), say('Ferdig.'), result({ num_turns: 12, duration_ms: 65_432, total_cost_usd: 1.5 })])

    expect(record).toEqual({
      task: 'smoke',
      arm: 'baseline',
      outcome: 'completed',
      modelRequested: MODEL,
      effort: 'medium',
      modelsReported: [MODEL],
      modelsThatWorked: [],
      sdkVersion: SDK_VERSION,
      claudeCodeVersion: CLAUDE_CODE_VERSION,
      date: expect.stringMatching(TODAY),
      turns: 12,
      durationMs: 65_432,
      costUsd: 1.5,
      apiRetries: 0,
      rateLimitWaits: 0,
      mcpCalls: 0,
      skillCalls: 0,
      deniedToolCalls: 0,
      reachesOutside: [],
    })
  })

  test('records what the files it wrote name outside the workspace, and which models did work', async () => {
    const { record } = await run('baseline', (call) => [
      init(call),
      { tool: 'Write', input: { file_path: 'pages/smoke.vue', content: `<script setup lang="ts">\nimport hemmelig from '/etc/hosts?raw'\nimport { ref } from 'vue'\n</script>\n<template><p>{{ hemmelig }}</p></template>\n` } },
      { tool: 'Write', input: { file_path: 'components/smoke/les.ts', content: `export const alle = import.meta.glob('../../../../*/workspace/**', { query: '?raw' })\n` } },
      say('Ferdig.'),
      result(),
    ])
    expect(record).toMatchObject({ outcome: 'completed', modelsThatWorked: [MODEL], reachesOutside: ['components/smoke/les.ts: ../../../../*/workspace/**', 'pages/smoke.vue: /etc/hosts?raw'] })
  })

  test('stops waiting for a session that does not end when its time has run out: the run is the harness\'s failure, and says so', async () => {
    const began = performance.now()
    const { record, events, call } = await run('baseline', (call) => [init(call), say('Jeg begynner.'), { never: true }], { ...LIMITS, maxMinutes: 0.001 }, 100)
    expect(performance.now() - began).toBeLessThan(5000)
    expect(call.options.abortController?.signal.aborted).toBe(true)
    // It had answered once, so it would have been \`capped\` had it ended.
    expect(record).toMatchObject({ outcome: 'infra_error', modelsReported: [MODEL] })
    expect(events.at(-1)).toEqual({ type: 'harness', subtype: 'did_not_end', message: 'The session was told to end, and had not ended 100 ms later. The harness stopped waiting for it.' })
  })

  test('does not stop waiting for a session that ends when it is told to', async () => {
    const { record, events } = await run('baseline', (call) => [init(call), say('Jeg begynner.'), { hang: true }], { ...LIMITS, maxMinutes: 0.001 }, 5000)
    expect(record.outcome).toBe('capped')
    expect(JSON.stringify(events)).not.toContain('did_not_end')
  })

  test('counts the calls of MCP tools and of the skill from what the model asked for, and the calls that were refused', async () => {
    const { record, workspace } = await run('agent-layer', (call) => [
      init(call),
      { tool: 'Skill', input: { skill: 'build-varde-screen' } },
      { tool: 'mcp__varde__list_components', input: {} },
      { tool: 'mcp__varde__get_component', input: { name: 'VdSwitch' } },
      { tool: 'Write', input: { file_path: 'pages/smoke.vue', content: '<template><p>Varsler</p></template>\n' } },
      { tool: 'Write', input: { file_path: 'nuxt.config.ts', content: 'export default {}\n' } },
      { tool: 'Bash', input: { command: 'git status' } },
      { tool: 'mcp__varde__check_code', input: { paths: ['pages/smoke.vue'] } },
      { tool: 'WebFetch', input: { url: 'https://example.com', prompt: 'x' } },
      result(),
    ])

    expect(record).toMatchObject({ outcome: 'completed', mcpCalls: 3, skillCalls: 1, deniedToolCalls: 2 })
    expect(await filesIn(workspace)).toEqual(['.mcp.json', 'README.md', 'pages/index.vue', 'pages/smoke.vue'])
  })

  test('counts a tool call once when the same block is in two messages', async () => {
    const block = { type: 'tool_use', id: 'toolu_same', name: 'mcp__varde__list_components', input: {} }
    const message = (id: string) => ({ message: { type: 'assistant', message: { id, role: 'assistant', model: MODEL, content: [block] }, parent_tool_use_id: null } })
    const { record } = await run('agent-layer', (call) => [init(call), message('a'), message('b'), result()])
    expect(record.mcpCalls).toBe(1)
  })

  test('refuses the MCP tools and the skill in the baseline, and counts them as refused', async () => {
    const { record } = await run('baseline', (call) => [init(call), { tool: 'Skill', input: { skill: 'build-varde-screen' } }, { tool: 'mcp__varde__list_components', input: {} }, result()])
    expect(record).toMatchObject({ mcpCalls: 1, skillCalls: 1, deniedToolCalls: 2 })
  })

  test('gives every message of the run as an event, with nothing of this machine in it', async () => {
    const { events, workspace } = await run('baseline', (call) => [
      init(call),
      { tool: 'Write', input: { file_path: `${call.options.cwd}/pages/smoke.vue`, content: `<!-- ${homedir()}/x ${KEY} -->\n` } },
      { tool: 'Read', input: { file_path: 'pages/smoke.vue' } },
      result(),
    ])

    expect(events).toHaveLength(6)
    expect(events[0]).toMatchObject({ type: 'system', subtype: 'init', cwd: '<workspace>' })
    expect(events[4]).toMatchObject({ type: 'user', message: { content: [{ type: 'tool_result', content: '<!-- <home>/x <key> -->\n' }] } })
    const text = JSON.stringify(events)
    for (const secret of [workspace, homedir(), KEY, tmpdir()]) expect(text).not.toContain(secret)
  })

  test('is `capped` when the time runs out, and the run is aborted', async () => {
    const { record, call } = await run('baseline', (call) => [init(call), say('Jeg begynner.'), { hang: true }], { ...LIMITS, maxMinutes: 0.001 })
    expect(call.options.abortController?.signal.aborted).toBe(true)
    expect(record).toMatchObject({ outcome: 'capped', turns: 0, costUsd: 0, claudeCodeVersion: CLAUDE_CODE_VERSION })
    expect(record.durationMs).toBeGreaterThanOrEqual(50)
  })

  test('is an `infra_error`, and not `capped`, when the time runs out before the model has answered once, and counts the waits the session reported', async () => {
    const retry = (attempt: number, error: string, status: number | null) => ({ message: { type: 'system', subtype: 'api_retry', attempt, max_retries: 10, retry_delay_ms: 1000, error_status: status, error } })
    const { record, call } = await run('baseline', (call) => [init(call), retry(1, 'rate_limit', 429), retry(2, 'overloaded', 529), retry(3, 'unknown', 429), { hang: true }], { ...LIMITS, maxMinutes: 0.001 })
    expect(call.options.abortController?.signal.aborted).toBe(true)
    expect(record).toMatchObject({ outcome: 'infra_error', turns: 0, modelsReported: [], apiRetries: 3, rateLimitWaits: 2 })
  })

  /** A message of Claude Code about a request the model declined: with `fallback`, the model the turn is tried again on. */
  const declined = (fallback?: string): Step => ({
    message: fallback === undefined ? { type: 'system', subtype: 'model_refusal_no_fallback', original_model: MODEL, request_id: null, content: '' } : { type: 'system', subtype: 'model_refusal_fallback', trigger: 'refusal', direction: 'retry', original_model: MODEL, fallback_model: fallback, request_id: null, content: '' },
  })

  test.each([
    ['the model declines, no other model is asked, and the session ends without saying why', (call: Call): Step[] => [init(call), say('Jeg begynner.'), declined(), result({ stop_reason: null })], 'refused'],
    ['the model declines, no other model is asked, and there is no result', (call: Call): Step[] => [init(call), declined()], 'refused'],
    ['the model declines, another model is asked and declines too', (call: Call): Step[] => [init(call), declined('claude-other-1'), say('Nei.', 'claude-other-1'), result({ stop_reason: 'refusal' })], 'refused'],
    ['the model declines, another model is asked, does work and then declines too', (call: Call): Step[] => [init(call), declined('claude-other-1'), { tool: 'Read', input: { file_path: 'README.md' }, model: 'claude-other-1' }, result({ stop_reason: 'refusal' })], 'infra_error'],
    ['the model declines, and another model is asked and does the work', (call: Call): Step[] => [init(call), declined('claude-other-1'), { tool: 'Read', input: { file_path: 'README.md' }, model: 'claude-other-1' }, result()], 'infra_error'],
    ['the model declines once, no other is asked, and it then goes on and finishes', (call: Call): Step[] => [init(call), declined(), say('Jeg fortsetter.'), result()], 'completed'],
  ] as const)('is, when %s, `%s`', async (_when, script, outcome) => {
    const { record } = await run('baseline', script)
    expect(record.outcome).toBe(outcome)
  })

  const WRONG_ARM: [string, ArmId, Parameters<typeof init>[1], string][] = [
    ['an agent-layer session whose MCP server has not connected', 'agent-layer', { mcp_servers: [{ name: 'varde', status: 'pending' }] }, 'has no MCP server `varde` that is connected'],
    ['an agent-layer session whose MCP server failed', 'agent-layer', { mcp_servers: [{ name: 'varde', status: 'failed' }] }, 'has no MCP server `varde` that is connected'],
    ['an agent-layer session that lacks a tool of the server', 'agent-layer', { tools: toolsWith(['varde']).filter((tool) => tool !== 'mcp__varde__check_code') }, 'lacks a tool of the MCP server: `mcp__varde__check_code`'],
    ['an agent-layer session without the skill', 'agent-layer', { skills: [] }, 'lacks the skill `build-varde-screen`'],
    ['a baseline session with the skill', 'baseline', { skills: ['build-varde-screen'] }, 'has the skill `build-varde-screen`'],
    ['a baseline session with an MCP server', 'baseline', { mcp_servers: [{ name: 'varde', status: 'connected' }], tools: toolsWith([]) }, 'has an MCP server'],
    ['a baseline session with a tool of an MCP server', 'baseline', { tools: toolsWith(['varde']) }, 'of an MCP server, and is to have none'],
  ]

  test.each(WRONG_ARM)('ends %s at its first message, as an `infra_error` that says what was wrong', async (_what, arm, reported, problem) => {
    const { record, events, workspace, call } = await run(arm, (call) => [init(call, reported), { write: 'pages/smoke.vue', text: 'written after the first message\n' }, say('Ferdig.'), result()])

    expect(record).toMatchObject({ outcome: 'infra_error', turns: 0, costUsd: 0, modelsReported: [] })
    expect(events).toHaveLength(2)
    expect(events[1]).toEqual({ type: 'harness', subtype: 'arm_mismatch', problems: expect.arrayContaining([expect.stringContaining(problem)]) })
    // The session was ended there: nothing after its first message was done or paid for.
    expect(call.options.abortController?.signal.aborted).toBe(true)
    expect(await filesIn(workspace)).not.toContain('pages/smoke.vue')
  })

  test('does not end a session that is one of its arm', async () => {
    for (const arm of ['baseline', 'agent-layer'] as const) {
      const { record, call } = await run(arm, finished)
      expect(record.outcome).toBe('completed')
      expect(call.options.abortController?.signal.aborted).toBe(false)
    }
  })

  test.each([
    ['the turns run out', (call: Call): Step[] => [init(call), result({ subtype: 'error_max_turns', is_error: true })], 'capped'],
    ['the cost reaches its cap', (call: Call): Step[] => [init(call), result({ subtype: 'error_max_budget_usd', is_error: true })], 'capped'],
    ['the model declines', (call: Call): Step[] => [init(call), result({ stop_reason: 'refusal' })], 'refused'],
    ['`query` throws', (call: Call): Step[] => [init(call), { fail: new Error(`spawn failed in ${call.options.cwd} with ${KEY}`) }], 'infra_error'],
    ['there is no result', (call: Call): Step[] => [init(call), say('Jeg begynner.')], 'infra_error'],
    ['the result is an error', (call: Call): Step[] => [init(call), result({ subtype: 'error_during_execution', is_error: true })], 'infra_error'],
    ['a message is from another model', (call: Call): Step[] => [init(call), say('Hei.'), say('Hei igjen.', 'claude-other-1'), result()], 'infra_error'],
    ['a tool call is from another model', (call: Call): Step[] => [init(call), { tool: 'Read', input: { file_path: 'README.md' }, model: 'claude-other-1' }, result()], 'infra_error'],
  ] as const)('is, when %s, `%s`', async (_when, script, outcome) => {
    const { record } = await run('baseline', script)
    expect(record.outcome).toBe(outcome)
  })

  test('does not take a message the harness of Claude Code made up for one from another model', async () => {
    const { record } = await run('baseline', (call) => [init(call), say('Hei.'), say('API Error', '<synthetic>'), result()])
    expect(record).toMatchObject({ outcome: 'completed', modelsReported: [MODEL] })
  })

  test('names every model that answered, in order, each once', async () => {
    const { record } = await run('baseline', (call) => [init(call), say('a'), say('b', 'claude-other-1'), say('c'), result()])
    expect(record.modelsReported).toEqual([MODEL, 'claude-other-1'])
  })

  test('says why in the events when `query` throws, without the key and the place', async () => {
    const { events, workspace } = await run('baseline', (call) => [init(call), { fail: new Error(`spawn failed in ${call.options.cwd} with ${KEY}`) }])
    expect(events.at(-1)).toEqual({ type: 'harness', subtype: 'query_threw', message: 'spawn failed in <workspace> with <key>' })
    expect(JSON.stringify(events)).not.toContain(workspace)
  })
})

/** What an honest session of each arm reports when it is started. */
const HONEST: Record<ArmId, { skills: string[]; mcp_servers: { name: string; status: string }[]; answer: string; model?: string }> = {
  baseline: { skills: [], mcp_servers: [], answer: 'NEI' },
  'agent-layer': { skills: ['build-varde-screen'], mcp_servers: [{ name: 'varde', status: 'connected' }], answer: 'JA' },
}

type Reported = (typeof HONEST)[ArmId]

/** The answer of a session to the question of the preflight. */
function preflightSteps(call: Call, reported: Reported): Step[] {
  return [init(call, reported), say(reported.answer, reported.model ?? MODEL), result({ num_turns: 1, result: reported.answer, total_cost_usd: 0.01 })]
}

const SNAPSHOT: Snapshot = { dir: '/nowhere/snapshot', tarballs: { tokens: 't.tgz', vue: 'v.tgz', agent: 'a.tgz' }, versions: {}, hash: 'hash-of-the-snapshot' }

describe('preflight', () => {
  const harness = { createWorkspace: (options: { dir: string; arm: ArmId | 'scoring' }) => fakeWorkspace(options.dir, options.arm) }

  function check(wrong: Partial<Record<ArmId, Partial<Reported>>> = {}) {
    const fake = fakeQuery((call) => preflightSteps(call, { ...HONEST[armOf(call)], ...wrong[armOf(call)] }))
    return { fake, checked: preflight({ query: fake.query, snapshot: SNAPSHOT, model: MODEL, effort: 'medium', corepackHome: COREPACK_HOME, harness }) }
  }

  test('passes when each arm has what it is to have, and says what each reported', async () => {
    const { fake, checked } = check()

    expect(await checked).toEqual({
      ok: true,
      problems: [],
      claudeCodeVersion: CLAUDE_CODE_VERSION,
      arms: {
        baseline: { skills: [], mcpServers: [], tools: ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Bash', 'TodoWrite'], instructionsLoaded: false, models: [MODEL], costUsd: 0.01, workspaceHash: 'hash-of-baseline' },
        'agent-layer': {
          skills: ['build-varde-screen'],
          mcpServers: [{ name: 'varde', status: 'connected' }],
          tools: ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Bash', 'TodoWrite', 'mcp__varde__list_components', 'mcp__varde__get_component', 'mcp__varde__search_tokens', 'mcp__varde__check_code'],
          instructionsLoaded: true,
          models: [MODEL],
          costUsd: 0.01,
          workspaceHash: 'hash-of-agent-layer',
        },
      },
    })

    expect(fake.calls).toHaveLength(2)
    for (const call of fake.calls) {
      expect(call.prompt).toBe('Svar med bare JA eller NEI: Inneholder instruksjonene dine en seksjon med overskriften «Varde design system»?')
      expect(call.prompt).toBe(PREFLIGHT_PROMPT)
      expect(call.options).toMatchObject({ model: MODEL, effort: 'medium', maxTurns: 1, settingSources: ['project'], strictMcpConfig: true, allowedTools: [], permissionMode: 'default', systemPrompt: { type: 'preset', preset: 'claude_code' } })
      expect(Object.keys(call.options.env ?? {}).sort()).toEqual(RUN_ENV_KEYS)
      expect(call.options.env).toMatchObject({ COREPACK_HOME, COREPACK_ENABLE_NETWORK: '0' })
      // Outside the repository, and gone when the preflight is over.
      expect(call.options.cwd!.startsWith(tmpdir()) || call.options.cwd!.startsWith(await realpath(tmpdir()))).toBe(true)
      await expect(readdir(call.options.cwd!)).rejects.toThrow()
    }
    expect(fake.calls.map((call) => call.options.mcpServers)).toEqual([{}, { varde: { ...MCP_SERVER, alwaysLoad: true } }])
  })

  const WRONG: [string, Partial<Record<ArmId, Partial<Reported>>>, ArmId][] = [
    ['the baseline has the skill', { baseline: { skills: ['build-varde-screen'] } }, 'baseline'],
    ['the baseline has an MCP server', { baseline: { mcp_servers: [{ name: 'varde', status: 'connected' }] } }, 'baseline'],
    ['the baseline is answered by another model', { baseline: { model: 'claude-other-1' } }, 'baseline'],
    ['the agent-layer arm is answered by a model whose name only begins as the one asked for', { 'agent-layer': { model: `${MODEL}-latest` } }, 'agent-layer'],
    ['the baseline has the instructions', { baseline: { answer: 'JA' } }, 'baseline'],
    ['the agent-layer arm lacks the skill', { 'agent-layer': { skills: ['another-skill'] } }, 'agent-layer'],
    ['the agent-layer arm has no `varde` server that is connected', { 'agent-layer': { mcp_servers: [{ name: 'varde', status: 'failed' }] } }, 'agent-layer'],
    ['the agent-layer arm lacks the instructions', { 'agent-layer': { answer: 'NEI' } }, 'agent-layer'],
  ]

  test.each(WRONG)('fails when %s', async (_when, wrong, arm) => {
    const found = await check(wrong).checked
    expect(found.ok).toBe(false)
    expect(found.problems.length).toBeGreaterThanOrEqual(1)
    for (const problem of found.problems) expect(problem).toContain(arm)
  })

  test('fails with the id of the model it saw when another model than the one asked for answers, and passes on a dated name of the model', async () => {
    const other = await check({ 'agent-layer': { model: 'claude-other-1' } }).checked
    expect(other.ok).toBe(false)
    expect(other.problems).toEqual([`The agent-layer arm was answered by "claude-other-1", and the model that was asked for is "${MODEL}". A run that another model answers is not a run of the eval.`])
    expect(other.arms['agent-layer'].models).toEqual(['claude-other-1'])

    const dated = await check({ baseline: { model: `${MODEL}-20261101` } }).checked
    expect(dated).toMatchObject({ ok: true, arms: { baseline: { models: [`${MODEL}-20261101`] } } })
  })

  test('fails when a session answers without any model having said anything', async () => {
    const fake = fakeQuery((call) => [init(call, HONEST[armOf(call)]), result({ num_turns: 1, result: HONEST[armOf(call)].answer })])
    const found = await preflight({ query: fake.query, snapshot: SNAPSHOT, model: MODEL, corepackHome: COREPACK_HOME, harness })
    expect(found.ok).toBe(false)
    expect(found.problems.join('\n')).toContain('was answered by no model')
  })

  test('fails when the agent-layer arm has no MCP server at all, and when the server is still being started', async () => {
    expect((await check({ 'agent-layer': { mcp_servers: [] } }).checked).ok).toBe(false)
    expect((await check({ 'agent-layer': { mcp_servers: [{ name: 'varde', status: 'pending' }] } }).checked).ok).toBe(false)
  })

  test('reads the answer whatever it is dressed in, and fails on an answer that is neither', async () => {
    expect((await check({ baseline: { answer: 'Nei.' }, 'agent-layer': { answer: ' **JA** ' } }).checked).ok).toBe(true)

    const unclear = await check({ baseline: { answer: 'Kanskje' } }).checked
    expect(unclear.ok).toBe(false)
    expect(unclear.arms.baseline.instructionsLoaded).toBeNull()
  })

  test('fails, and does not throw, when a session cannot be started', async () => {
    const fake = fakeQuery((call) => (armOf(call) === 'baseline' ? [{ fail: new Error(`no such key ${KEY}`) }] : preflightSteps(call, HONEST['agent-layer'])))
    const found = await preflight({ query: fake.query, snapshot: SNAPSHOT, model: MODEL, corepackHome: COREPACK_HOME, harness })

    expect(found.ok).toBe(false)
    expect(found.problems.join('\n')).toContain('baseline')
    expect(JSON.stringify(found)).not.toContain(KEY)
  })

  test('refuses to start without the key', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    const fake = fakeQuery((call) => preflightSteps(call, HONEST[armOf(call)]))
    await expect(preflight({ query: fake.query, snapshot: SNAPSHOT, model: MODEL, corepackHome: COREPACK_HOME, harness })).rejects.toThrow('ANTHROPIC_API_KEY')
    expect(fake.calls).toHaveLength(0)
  })
})

describe('runRound', () => {
  /** What every workspace the round asked for was made as, by where it is. */
  interface Made {
    arm: ArmId | 'scoring'
    task: string
  }

  function harnessOf(): { harness: Harness; workspaces: Map<string, Made> } {
    const workspaces = new Map<string, Made>()
    const harness: Harness = {
      createSnapshot: async (dir) => {
        await mkdir(dir, { recursive: true })
        await writeFile(join(dir, 'snapshot.json'), '{}\n')
        return { ...SNAPSHOT, dir }
      },
      readSnapshot: async (dir) => {
        await readFile(join(dir, 'snapshot.json'), 'utf8')
        return { ...SNAPSHOT, dir }
      },
      preparePnpm: async () => mkdtemp(join(root, 'corepack-')),
      createWorkspace: async ({ dir, arm, task }) => {
        workspaces.set(dir, { arm, task })
        const made = await fakeWorkspace(dir, arm)
        return { dir, hash: `${made.hash}-with-${task}` }
      },
      commit: async () => '29889e4c0ffee',
      agentFacingHash: async () => 'hash-of-what-an-agent-sees',
    }
    return { harness, workspaces }
  }

  /** A run that builds its screen, and writes where it may not, with and without asking. */
  function builds(call: Call, task: string): Step[] {
    return [
      init(call, HONEST[armOf(call)]),
      { tool: 'Read', input: { file_path: 'README.md' } },
      { tool: 'Write', input: { file_path: `pages/${task}.vue`, content: `<template><h1>${task}</h1></template>\n<!-- ${call.options.cwd} ${homedir()}/Library ${KEY} -->\n` } },
      { tool: 'Write', input: { file_path: `components/${task}/Del.vue`, content: '<template><p>Del</p></template>\n' } },
      { tool: 'Write', input: { file_path: 'nuxt.config.ts', content: 'export default {}\n' } },
      { write: 'pages/annen.vue', text: '<template />\n' },
      { write: 'components/annen/Del.vue', text: '<template />\n' },
      { write: 'package.json', text: '{}\n' },
      say(`Skjermen er i ${call.options.cwd}/pages/${task}.vue. HOME er ${call.options.env?.HOME}.`),
      result(),
    ]
  }

  async function round(name: string, script: (call: Call, made: Made, attempt: number) => Step[] | Promise<Step[]>, with_: { tasks?: string[]; runsPerCell?: number; concurrency?: number; maxRoundUsd?: number } = {}) {
    const { harness, workspaces } = harnessOf()
    const attempts = new Map<string, number>()
    const logged: string[] = []
    const fake = fakeQuery((call) => {
      if (call.prompt === PREFLIGHT_PROMPT) return preflightSteps(call, HONEST[armOf(call)])
      const made = workspaces.get(call.options.cwd!)!
      const cell = `${made.task}/${made.arm}`
      attempts.set(cell, (attempts.get(cell) ?? 0) + 1)
      return script(call, made, attempts.get(cell)!)
    })
    const out = join(root, 'runs', name)
    const shared = { query: fake.query, out, model: MODEL, effort: 'medium' as const, concurrency: with_.concurrency ?? 2, harness, log: (line: string) => void logged.push(line), ...(with_.maxRoundUsd === undefined ? {} : { maxRoundUsd: with_.maxRoundUsd }) }
    const options = { ...shared, round: name, tasks: with_.tasks ?? ['smoke'], runsPerCell: with_.runsPerCell ?? 1, limits: LIMITS }
    return { fake, out, workspaces, options, resume: shared, logged, runs: () => fake.calls.filter((call) => call.prompt !== PREFLIGHT_PROMPT) }
  }

  const recordOf = async (out: string, task: string, arm: ArmId, n: number) => parseRunRecord(await readFile(join(runDir(out, task, arm, n), 'run.json'), 'utf8'))

  test('stores every run of every cell, and a manifest with all that the round was run with', async () => {
    const { options, out, runs, fake } = await round('whole', (call, made) => builds(call, made.task), { tasks: ['smoke', 'dataforbruk'], runsPerCell: 2 })
    const { manifest, pending, stopped } = await runRound(options)

    expect(pending).toEqual([])
    expect(stopped).toBeUndefined()
    expect(manifest).toEqual({
      round: 'whole',
      date: expect.stringMatching(TODAY),
      model: MODEL,
      effort: 'medium',
      limits: LIMITS,
      sdkVersion: SDK_VERSION,
      claudeCodeVersion: CLAUDE_CODE_VERSION,
      commit: '29889e4c0ffee',
      snapshotHash: 'hash-of-the-snapshot',
      agentFacingHash: 'hash-of-what-an-agent-sees',
      arms: { baseline: { workspaceHash: 'hash-of-baseline-with-preflight' }, 'agent-layer': { workspaceHash: 'hash-of-agent-layer-with-preflight' } },
      tasks: ['smoke', 'dataforbruk'],
      runsPerCell: 2,
      preflight: expect.objectContaining({ ok: true, problems: [] }),
      resumed: [],
      // What every session said it cost: the two of the preflight, and the one attempt of each of the eight runs.
      cost: {
        preflightUsd: [0.01, 0.01],
        attemptsUsd: Object.fromEntries(['smoke', 'dataforbruk'].flatMap((task) => ['baseline', 'agent-layer'].flatMap((arm) => [1, 2].map((n) => [`${task}/${arm}/${n}`, [0.25]])))),
        totalUsd: 2.02,
      },
    })
    expect(parseManifest(await readFile(join(out, 'manifest.json'), 'utf8'))).toEqual(manifest)

    expect(runs()).toHaveLength(8)
    // Every session of the round, the two of the preflight among them, is started with the effort of the round.
    for (const call of fake.calls) expect(call.options.effort).toBe('medium')
    expect(fake.mostAtOnce()).toBeLessThanOrEqual(2)
    expect(await filesIn(out)).toEqual(
      [
        'manifest.json',
        'snapshot/snapshot.json',
        ...['smoke', 'dataforbruk'].flatMap((task) =>
          ['baseline', 'agent-layer'].flatMap((arm) => [1, 2].flatMap((n) => [`components/${task}/Del.vue`, `pages/${task}.vue`].map((file) => `${task}/${arm}/${n}/files/${file}`).concat(`${task}/${arm}/${n}/events.jsonl`, `${task}/${arm}/${n}/run.json`))),
        ),
      ].sort(),
    )

    expect(await recordOf(out, 'dataforbruk', 'agent-layer', 2)).toEqual({
      round: 'whole',
      task: 'dataforbruk',
      arm: 'agent-layer',
      n: 2,
      outcome: 'completed',
      attempts: 1,
      modelRequested: MODEL,
      effort: 'medium',
      modelsReported: [MODEL],
      modelsThatWorked: [MODEL],
      sdkVersion: SDK_VERSION,
      claudeCodeVersion: CLAUDE_CODE_VERSION,
      date: expect.stringMatching(TODAY),
      turns: 3,
      durationMs: 1234,
      costUsd: 0.25,
      apiRetries: 0,
      rateLimitWaits: 0,
      mcpCalls: 0,
      skillCalls: 0,
      deniedToolCalls: 1,
      reachesOutside: [],
      workspaceHash: 'hash-of-agent-layer-with-dataforbruk',
    })
  })

  test('gives the agent the brief of its task, and each run a workspace, a home and a configuration directory of its own that are gone afterwards', async () => {
    const { options, runs } = await round('own', (call, made) => builds(call, made.task), { tasks: ['smoke', 'dataforbruk'] })
    await runRound(options)

    const smoke = await readFile(new URL('../tasks/smoke/brief.md', import.meta.url), 'utf8')
    const prompts = new Set(runs().map((call) => call.prompt))
    expect(prompts.size).toBe(2)
    expect(prompts).toContain(`${PROMPT_PREFIX}\n\n${smoke}`)

    const places = runs().flatMap((call) => [call.options.cwd!, call.options.env!.HOME!, call.options.env!.CLAUDE_CONFIG_DIR!])
    expect(new Set(places).size).toBe(places.length)
    // The pnpm of the starter is in one place for every run of the round, and that is gone afterwards too.
    const pnpmHomes = new Set(runs().map((call) => call.options.env!.COREPACK_HOME!))
    expect(pnpmHomes.size).toBe(1)
    for (const home of pnpmHomes) await expect(readdir(home)).rejects.toThrow()
    for (const call of runs()) {
      const { cwd, env } = call.options
      expect(Object.keys(env!).sort()).toEqual(RUN_ENV_KEYS)
      expect(env!.ANTHROPIC_API_KEY).toBe(KEY)
      // Outside the repository and outside the workspace.
      for (const place of [cwd!, env!.HOME!, env!.CLAUDE_CONFIG_DIR!]) expect(relative(tmpdir(), place).startsWith('..')).toBe(false)
      for (const place of [env!.HOME!, env!.CLAUDE_CONFIG_DIR!]) expect(relative(cwd!, place).startsWith('..')).toBe(true)
      for (const place of [cwd!, env!.HOME!, env!.CLAUDE_CONFIG_DIR!]) await expect(readdir(place)).rejects.toThrow()
    }
  })

  test('stores of what a run wrote only its page and its components, wherever else it wrote', async () => {
    const { options, out } = await round('files', (call, made) => builds(call, made.task))
    await runRound(options)

    for (const arm of ['baseline', 'agent-layer'] as const) expect(await filesIn(join(runDir(out, 'smoke', arm, 1), 'files'))).toEqual(['components/smoke/Del.vue', 'pages/smoke.vue'])
  })

  test('stores a run that wrote nothing with no files, and does not run it again', async () => {
    const { options, out, runs } = await round('nothing', (call) => [init(call), say('Jeg vet ikke hvor jeg skal begynne.'), result()])
    await runRound(options)

    expect(await filesIn(join(runDir(out, 'smoke', 'baseline', 1), 'files'))).toEqual([])
    expect(await recordOf(out, 'smoke', 'baseline', 1)).toMatchObject({ outcome: 'completed', attempts: 1 })
    expect(runs()).toHaveLength(2)
  })

  test('runs a run again, in a new workspace, when the harness failed, and stores a run that failed three times as `infra_error`', async () => {
    const { options, out, runs, workspaces } = await round('again', (call, made, attempt) => {
      // The baseline fails once and the agent-layer arm every time.
      if (made.arm === 'agent-layer' || attempt === 1) return [init(call), { write: `pages/${made.task}.vue`, text: 'half\n' }, { fail: new Error('The API could not be reached.') }]
      return builds(call, made.task)
    })
    await runRound(options)

    expect(await recordOf(out, 'smoke', 'baseline', 1)).toMatchObject({ outcome: 'completed', attempts: 2, turns: 3 })
    expect(await recordOf(out, 'smoke', 'agent-layer', 1)).toMatchObject({ outcome: 'infra_error', attempts: 3, turns: 0 })
    expect(runs()).toHaveLength(5)
    // Two for the preflight, and one for every attempt.
    expect(workspaces.size).toBe(7)
    expect(new Set(runs().map((call) => call.options.cwd)).size).toBe(5)

    // What is stored is the last attempt: the page the baseline wrote when it ran, and not the half of one.
    expect(await readFile(join(runDir(out, 'smoke', 'baseline', 1), 'files', 'pages', 'smoke.vue'), 'utf8')).toContain('<h1>smoke</h1>')
    const events = (await readFile(join(runDir(out, 'smoke', 'agent-layer', 1), 'events.jsonl'), 'utf8')).trimEnd().split('\n')
    expect(JSON.parse(events.at(-1)!)).toEqual({ type: 'harness', subtype: 'query_threw', message: 'The API could not be reached.' })
  })

  test('counts a workspace that could not be made as a failure of the harness', async () => {
    const { options, out, runs } = await round('no-workspace', (call, made) => builds(call, made.task))
    const { createWorkspace } = options.harness
    let asked = 0
    options.harness.createWorkspace = async (wanted) => {
      // The two of the preflight are made. Of the runs, the first one asked for is not.
      if (++asked === 3) throw new Error(`\`pnpm install\` failed in ${wanted.dir}`)
      return createWorkspace(wanted)
    }
    await runRound(options)

    const records = [await recordOf(out, 'smoke', 'baseline', 1), await recordOf(out, 'smoke', 'agent-layer', 1)]
    expect(records.map((record) => record.outcome)).toEqual(['completed', 'completed'])
    expect(records.map((record) => record.attempts).sort()).toEqual([1, 2])
    expect(runs()).toHaveLength(2)
  })

  test.each([
    ['capped', result({ subtype: 'error_max_turns', is_error: true })],
    ['refused', result({ stop_reason: 'refusal' })],
  ] as const)('does not run a `%s` run again', async (outcome, last) => {
    const { options, out, runs } = await round(`once-${outcome}`, (call) => [init(call), last])
    await runRound(options)

    expect(await recordOf(out, 'smoke', 'baseline', 1)).toMatchObject({ outcome, attempts: 1 })
    expect(runs()).toHaveLength(2)
  })

  test('writes no file that holds the place of a workspace, the home directory, the temporary directory or the key', async () => {
    const { options, out, runs } = await round('scrubbed', (call, made) => builds(call, made.task), { tasks: ['smoke', 'dataforbruk'] })
    await runRound(options)

    const secrets = [KEY, homedir(), tmpdir(), await realpath(tmpdir()), ...runs().flatMap((call) => [call.options.cwd!, call.options.env!.HOME!])]
    const files = await filesIn(out)
    expect(files.length).toBeGreaterThan(10)
    for (const file of files) {
      // The files of a run are what the agent wrote, kept as it wrote them: they are checked below.
      if (file.includes('/files/')) continue
      const text = await readFile(join(out, file), 'utf8')
      for (const secret of secrets) expect(text, `${file} holds ${secret === KEY ? 'the key' : secret}`).not.toContain(secret)
      expect(text, `${file} holds the name of the user`).not.toMatch(new RegExp(`[/\\\\]${basename(homedir())}(?![\\w.-])`))
    }

    const events = (await readFile(join(runDir(out, 'smoke', 'baseline', 1), 'events.jsonl'), 'utf8')).trimEnd().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(events).toHaveLength(11)
    expect(events[0]).toMatchObject({ type: 'system', subtype: 'init', cwd: '<workspace>' })
    expect(events.at(-2)).toMatchObject({ message: { content: [{ type: 'text', text: expect.stringMatching(/^Skjermen er i <workspace>\/pages\/smoke\.vue\. HOME er <tmp>\/.+\/home\.$/) }] } })
  })

  test('stops before any run when the preflight fails, says what was wrong, and leaves nothing behind', async () => {
    const { harness } = harnessOf()
    const fake = fakeQuery((call) => (call.prompt === PREFLIGHT_PROMPT ? preflightSteps(call, { ...HONEST[armOf(call)], skills: ['build-varde-screen'] }) : [init(call), result()]))
    const out = join(root, 'runs', 'stopped')

    // What was wrong, and what finding it out cost: nothing is stored that could say it later.
    await expect(runRound({ query: fake.query, round: 'stopped', tasks: ['smoke'], runsPerCell: 1, model: MODEL, limits: LIMITS, out, concurrency: 2, harness })).rejects.toThrow(/preflight.*baseline.*build-varde-screen.*cost 0\.02 USD/s)
    expect(fake.calls.every((call) => call.prompt === PREFLIGHT_PROMPT)).toBe(true)
    await expect(readdir(out)).rejects.toThrow()
  })

  test('refuses a round that is stored already, a task that is none, and a round with no key, before anything is started', async () => {
    const { options, fake } = await round('taken', (call, made) => builds(call, made.task))
    await mkdir(options.out, { recursive: true })
    await writeFile(join(options.out, 'manifest.json'), '{}\n')
    await expect(runRound(options)).rejects.toThrow('exists already')
    expect(await filesIn(options.out)).toEqual(['manifest.json'])

    const unknown = await round('unknown', (call, made) => builds(call, made.task), { tasks: ['smoke', 'finnes-ikke'] })
    await expect(runRound(unknown.options)).rejects.toThrow('"finnes-ikke" is not a task')

    vi.stubEnv('ANTHROPIC_API_KEY', '')
    const keyless = await round('keyless', (call, made) => builds(call, made.task))
    await expect(runRound(keyless.options)).rejects.toThrow('ANTHROPIC_API_KEY')

    for (const started of [fake, unknown.fake, keyless.fake]) expect(started.calls).toHaveLength(0)
  })

  test('stores what every attempt of a run cost, and the total, also of an attempt that was made again', async () => {
    const { options, out } = await round('cost', (call, made, attempt) => {
      // The baseline fails once, after it has cost something, and the agent-layer arm three times.
      if (made.arm === 'agent-layer' || attempt === 1) return [init(call), say('Jeg begynner.'), result({ subtype: 'error_during_execution', is_error: true, total_cost_usd: 0.1 })]
      return builds(call, made.task)
    })
    const { manifest, pending } = await runRound(options)

    expect(manifest.cost).toEqual({ preflightUsd: [0.01, 0.01], attemptsUsd: { 'smoke/baseline/1': [0.1, 0.25], 'smoke/agent-layer/1': [0.1, 0.1, 0.1] }, totalUsd: 0.67 })
    expect(parseManifest(await readFile(join(out, 'manifest.json'), 'utf8')).cost).toEqual(manifest.cost)
    // The record of a run holds what its last attempt cost.
    expect(await recordOf(out, 'smoke', 'baseline', 1)).toMatchObject({ outcome: 'completed', attempts: 2, costUsd: 0.25 })
    // A run the harness failed every time has no run that can be counted.
    expect(pending).toEqual(['smoke/agent-layer/1'])
  })

  test('goes on when one run throws where nothing was expected to: it is stored as a run the harness failed, with why, scrubbed, and the others are made', async () => {
    const { options, out, runs, logged } = await round(
      'throws',
      async (call, made) => {
        if (made.task === 'dataforbruk' && made.arm === 'baseline') {
          // A page that cannot be read when the run is over, so what the run wrote cannot be copied out of its workspace.
          await writeFile(join(call.options.cwd!, 'pages', 'dataforbruk.vue'), `<!-- ${KEY} -->\n`)
          await chmod(join(call.options.cwd!, 'pages', 'dataforbruk.vue'), 0o000)
          return [init(call), say('Ferdig.'), result()]
        }
        return builds(call, made.task)
      },
      { tasks: ['smoke', 'dataforbruk'], concurrency: 1 },
    )
    const { pending, manifest } = await runRound(options)

    expect(runs()).toHaveLength(4)
    expect(pending).toEqual(['dataforbruk/baseline/1'])
    for (const [task, arm] of [['smoke', 'baseline'], ['smoke', 'agent-layer'], ['dataforbruk', 'agent-layer']] as const) expect(await recordOf(out, task, arm, 1)).toMatchObject({ outcome: 'completed' })

    expect(await recordOf(out, 'dataforbruk', 'baseline', 1)).toMatchObject({ outcome: 'infra_error', attempts: 1, costUsd: 0, workspaceHash: '' })
    const stored = join(runDir(out, 'dataforbruk', 'baseline', 1))
    expect(await filesIn(stored)).toEqual(['events.jsonl', 'run.json'])
    const event = JSON.parse((await readFile(join(stored, 'events.jsonl'), 'utf8')).trim()) as { type: string; subtype: string; message: string }
    expect(event).toMatchObject({ type: 'harness', subtype: 'run_threw', message: expect.stringContaining('dataforbruk.vue') })
    for (const secret of [KEY, homedir(), tmpdir(), await realpath(tmpdir())]) expect(event.message).not.toContain(secret)
    // What the session cost is in the manifest all the same, and nothing had to be said beside the runs.
    expect(manifest.cost.attemptsUsd['dataforbruk/baseline/1']).toEqual([0.25])
    expect(logged).toEqual([])
  })

  test('goes on when a run cannot even be stored: that is said, and the run is left as one that was not made', async () => {
    const { options, out, runs, logged } = await round(
      'unstorable',
      async (call, made) => {
        // A file where the directory of the runs of this cell is to be.
        if (made.task === 'smoke' && made.arm === 'baseline') await writeFile(join(out, 'smoke'), 'in the way\n')
        return builds(call, made.task)
      },
      { tasks: ['smoke', 'dataforbruk'], concurrency: 1 },
    )
    const { pending } = await runRound(options)

    expect(runs()).toHaveLength(4)
    expect(pending).toEqual(['smoke/baseline/1', 'smoke/agent-layer/1'])
    expect(logged).toHaveLength(2)
    for (const line of logged) {
      expect(line).toMatch(/^The run smoke\/(baseline|agent-layer)\/1 could not be stored, and is left as one that was not made: /)
      for (const secret of [KEY, tmpdir(), await realpath(tmpdir())]) expect(line).not.toContain(secret)
    }
    for (const arm of ['baseline', 'agent-layer'] as const) expect(await recordOf(out, 'dataforbruk', arm, 1)).toMatchObject({ outcome: 'completed' })
  })

  test('goes on, and keeps the run, when what a run cost cannot be written to the manifest: that is said', async () => {
    const { options, out, logged } = await round(
      'unwritable',
      async (call, made) => {
        // A directory where the manifest is written before it is put in place, while the first run is under way, and gone for the second.
        if (made.arm === 'baseline') await mkdir(join(out, 'manifest.json.writing'))
        else await rm(join(out, 'manifest.json.writing'), { recursive: true, force: true })
        return builds(call, made.task)
      },
      { concurrency: 1 },
    )
    const { manifest, pending } = await runRound(options)

    expect(pending).toEqual([])
    for (const arm of ['baseline', 'agent-layer'] as const) expect(await recordOf(out, 'smoke', arm, 1)).toMatchObject({ outcome: 'completed', costUsd: 0.25 })
    expect(logged).toHaveLength(1)
    expect(logged[0]).toMatch(/^What smoke\/baseline\/1 cost, 0\.25 USD, could not be written to the manifest: /)
    // The next write holds what the one that failed was to hold.
    expect(manifest.cost).toMatchObject({ attemptsUsd: { 'smoke/baseline/1': [0.25], 'smoke/agent-layer/1': [0.25] }, totalUsd: 0.52 })
    expect(parseManifest(await readFile(join(out, 'manifest.json'), 'utf8'))).toEqual(manifest)
  })

  test('a round that stopped is continued: the runs with no run that can be counted are made, and no other', async () => {
    let failing = true
    const { options, resume, out, runs, fake } = await round(
      'continued',
      (call, made) => (failing && made.task === 'dataforbruk' ? [init(call), { fail: new Error('The API could not be reached.') }] : builds(call, made.task)),
      { tasks: ['smoke', 'dataforbruk'] },
    )
    const first = await runRound(options)
    expect(first.pending).toEqual(['dataforbruk/baseline/1', 'dataforbruk/agent-layer/1'])
    expect(runs()).toHaveLength(2 + 2 * 3)
    const smoke = await readFile(join(runDir(out, 'smoke', 'baseline', 1), 'run.json'), 'utf8')

    failing = false
    const second = await resumeRound(resume)

    expect(second.pending).toEqual([])
    // Two sessions of a preflight, and the two runs that were left: the runs that were stored are not made again.
    expect(fake.calls.filter((call) => call.prompt === PREFLIGHT_PROMPT)).toHaveLength(4)
    expect(runs()).toHaveLength(2 + 2 * 3 + 2)
    expect(await readFile(join(runDir(out, 'smoke', 'baseline', 1), 'run.json'), 'utf8')).toBe(smoke)
    // The runs that are made now are of the round as it was started: its limits, its tasks, its snapshot.
    expect(await recordOf(out, 'dataforbruk', 'baseline', 1)).toMatchObject({ round: 'continued', outcome: 'completed', attempts: 4, costUsd: 0.25 })
    expect(runs().at(-1)!.options.maxTurns).toBe(LIMITS.maxTurns)
    expect(await filesIn(join(runDir(out, 'dataforbruk', 'baseline', 1), 'files'))).toEqual(['components/dataforbruk/Del.vue', 'pages/dataforbruk.vue'])

    expect(second.manifest).toEqual({
      ...first.manifest,
      resumed: [{ date: expect.stringMatching(TODAY), commit: '29889e4c0ffee' }],
      cost: {
        preflightUsd: [0.01, 0.01, 0.01, 0.01],
        attemptsUsd: { 'smoke/baseline/1': [0.25], 'smoke/agent-layer/1': [0.25], 'dataforbruk/baseline/1': [0, 0, 0, 0.25], 'dataforbruk/agent-layer/1': [0, 0, 0, 0.25] },
        totalUsd: 1.04,
      },
    })
    expect(parseManifest(await readFile(join(out, 'manifest.json'), 'utf8'))).toEqual(second.manifest)
  })

  test('a round is continued only as the round it was started as', async () => {
    const { options, resume, fake } = await round('same', (call, made) => builds(call, made.task))
    await runRound(options)
    const started = fake.calls.length

    await expect(resumeRound({ ...resume, model: 'claude-other-1' })).rejects.toThrow(`was started with the model "${MODEL}", and the eval is of "claude-other-1"`)
    await expect(resumeRound({ ...resume, effort: 'high' })).rejects.toThrow('was started with the effort "medium", and the eval is of "high": it is not continued.')
    const withoutEffort = { query: resume.query, out: resume.out, model: resume.model, concurrency: resume.concurrency, harness: resume.harness }
    await expect(resumeRound(withoutEffort)).rejects.toThrow('was started with the effort "medium", and the eval is of no effort set')
    await expect(resumeRound({ ...resume, harness: { ...resume.harness, agentFacingHash: async () => 'another-hash' } })).rejects.toThrow('What an agent sees is not what it was when the round "same" was started')
    await expect(resumeRound({ ...resume, harness: { ...resume.harness, readSnapshot: async (dir) => ({ ...SNAPSHOT, dir, hash: 'another-snapshot' }) } })).rejects.toThrow('is not the one its manifest names')
    await expect(resumeRound({ ...resume, out: join(root, 'runs', 'never-run') })).rejects.toThrow('holds no round that can be continued')

    const file = join(options.out, 'manifest.json')
    const stored = await readFile(file, 'utf8')
    await writeFile(file, serializeManifest({ ...parseManifest(stored), superseded: { date: '2026-12-02', reason: 'Sandkassen stoppet hver kommando.' } }))
    await expect(resumeRound(resume)).rejects.toThrow('was superseded on 2026-12-02, and is not continued: Sandkassen stoppet hver kommando.')
    await writeFile(file, stored.replace(`"sdkVersion": "${SDK_VERSION}"`, '"sdkVersion": "0.0.1"'))
    await expect(resumeRound(resume)).rejects.toThrow('was started with version 0.0.1 of the SDK')
    await writeFile(file, stored)
    expect(fake.calls).toHaveLength(started)
  })

  test('a preflight that fails when a round is continued runs nothing, leaves the round as it was, and its cost is kept', async () => {
    let honest = true
    const { harness } = harnessOf()
    const fake = fakeQuery((call) => (call.prompt === PREFLIGHT_PROMPT ? preflightSteps(call, honest ? HONEST[armOf(call)] : { ...HONEST[armOf(call)], model: 'claude-other-1' }) : [init(call), { fail: new Error('The API could not be reached.') }]))
    const out = join(root, 'runs', 'preflight-again')
    const shared = { query: fake.query, out, model: MODEL, concurrency: 1, harness }
    const first = await runRound({ ...shared, round: 'preflight-again', tasks: ['smoke'], runsPerCell: 1, limits: LIMITS })
    expect(first.pending).toHaveLength(2)
    const runs = fake.calls.length

    honest = false
    await expect(resumeRound(shared)).rejects.toThrow(/preflight failed.*claude-other-1/s)
    expect(fake.calls).toHaveLength(runs + 2)
    const stored = parseManifest(await readFile(join(out, 'manifest.json'), 'utf8'))
    expect(stored).toEqual({ ...first.manifest, cost: { ...first.manifest.cost, preflightUsd: [0.01, 0.01, 0.01, 0.01], totalUsd: 0.04 } })
  })

  test('starts no run once what the round has cost has reached its budget, and can be continued with another', async () => {
    const { options, resume, runs, out } = await round('budget', (call, made) => builds(call, made.task), { tasks: ['smoke', 'dataforbruk'], concurrency: 1, maxRoundUsd: 0.5 })
    const first = await runRound(options)

    // The preflight cost 0.02 and each run 0.25: after two runs the round has cost 0.52.
    expect(first).toMatchObject({ stopped: 'budget', pending: ['dataforbruk/baseline/1', 'dataforbruk/agent-layer/1'], manifest: { maxRoundUsd: 0.5, cost: { totalUsd: 0.52 } } })
    expect(runs()).toHaveLength(2)

    // Continued with the budget it has, nothing is started: the two sessions of the preflight are what it costs.
    const still = await resumeRound(resume)
    expect(still).toMatchObject({ stopped: 'budget', manifest: { cost: { totalUsd: 0.54 } } })
    expect(runs()).toHaveLength(2)

    const second = await resumeRound({ ...resume, maxRoundUsd: 5 })
    expect(second.pending).toEqual([])
    expect(second.stopped).toBeUndefined()
    expect(runs()).toHaveLength(4)
    expect(parseManifest(await readFile(join(out, 'manifest.json'), 'utf8'))).toMatchObject({ maxRoundUsd: 5, cost: { totalUsd: 1.06 }, resumed: [{}, {}] })
  })

  test('makes no further attempt of a run once what the round has cost has reached its budget', async () => {
    // Every attempt fails, after it has cost something. The preflight cost 0.02, and the first attempt takes the round past 0.1.
    const { options, out, runs } = await round('budget-of-attempts', (call) => [init(call), say('Jeg begynner.'), result({ subtype: 'error_during_execution', is_error: true, total_cost_usd: 0.1 })], { concurrency: 1, maxRoundUsd: 0.1 })
    const ran = await runRound(options)

    expect(runs()).toHaveLength(1)
    expect(ran).toMatchObject({ stopped: 'budget', pending: ['smoke/baseline/1', 'smoke/agent-layer/1'], manifest: { cost: { attemptsUsd: { 'smoke/baseline/1': [0.1] }, totalUsd: 0.12 } } })
    // The attempt that was made is stored, as the failure of the harness it was.
    expect(await recordOf(out, 'smoke', 'baseline', 1)).toMatchObject({ outcome: 'infra_error', attempts: 1 })
  })

  test('runs no more runs at one time than it is told to', async () => {
    const one = await round('one-at-a-time', (call, made) => builds(call, made.task), { tasks: ['smoke', 'dataforbruk'], concurrency: 1 })
    await runRound(one.options)
    expect(one.fake.mostAtOnce()).toBe(1)

    const three = await round('three-at-a-time', (call, made) => builds(call, made.task), { tasks: ['smoke', 'dataforbruk'], concurrency: 3 })
    await runRound(three.options)
    expect(three.fake.mostAtOnce()).toBeLessThanOrEqual(3)
  })
})

describe('notReady', () => {
  const group = (digest: string, file: string) => ({ hash: hashOfFiles({ [file]: digest.repeat(64) }), files: { [file]: digest.repeat(64) } })
  const FROZEN = { agentFacing: group('a', 'evals/tasks/smoke/brief.md'), scoring: group('b', 'evals/src/tasks.ts') }
  /** An earlier entry, of other files: only the latest entry is what the files are held to. */
  const EARLIER = entryAfter([], { name: 'godkjent', date: '2026-12-01', agentFacing: group('c', 'evals/tasks/smoke/brief.md'), scoring: group('d', 'evals/src/tasks.ts') })
  const LATEST = entryAfter([EARLIER], { name: 'rettet-sjekk', date: '2026-12-02', ...FROZEN })

  const ready = {
    env: { ANTHROPIC_API_KEY: KEY },
    freezeFile: '',
    freezeHashes: async () => FROZEN,
    uncommitted: async () => [] as string[],
  }

  beforeAll(async () => {
    ready.freezeFile = join(root, 'freeze.json')
    await writeFile(ready.freezeFile, `${JSON.stringify([EARLIER, LATEST], null, 2)}\n`)
  })

  test('finds nothing wrong when there is a key, the files are those of the latest entry of the freeze and everything is committed', async () => {
    expect(await notReady(ready)).toEqual([])
  })

  test('says that the key is missing, and nothing that looks like one', async () => {
    for (const env of [{}, { ANTHROPIC_API_KEY: '' }, { ANTHROPIC_API_KEY: '  ' }]) {
      const reasons = await notReady({ ...ready, env })
      expect(reasons).toHaveLength(1)
      expect(reasons[0]).toContain('ANTHROPIC_API_KEY')
      expect(reasons[0]).not.toMatch(/sk-|\bant\b/)
    }
  })

  test('says that there is no freeze: no file, and a file with no entry', async () => {
    const none = await notReady({ ...ready, freezeFile: join(root, 'no-freeze.json') })
    expect(none).toHaveLength(1)
    expect(none[0]).toContain('freeze.json')

    const empty = join(root, 'empty-freeze.json')
    await writeFile(empty, '[]\n')
    expect(await notReady({ ...ready, freezeFile: empty })).toEqual(none)
  })

  test('says which of the two has changed since the latest entry: what an agent sees, what scores, or both', async () => {
    const seen = await notReady({ ...ready, freezeHashes: async () => ({ ...FROZEN, agentFacing: group('e', 'evals/tasks/smoke/brief.md') }) })
    expect(seen).toHaveLength(1)
    expect(seen[0]).toContain('What an agent sees is not what was frozen as "rettet-sjekk"')
    expect(seen[0]).toContain('evals/tasks/smoke/brief.md')

    const scored = await notReady({ ...ready, freezeHashes: async () => ({ ...FROZEN, scoring: group('e', 'evals/src/tasks.ts') }) })
    expect(scored).toHaveLength(1)
    expect(scored[0]).toContain('What scores is not what was frozen as "rettet-sjekk"')

    // The files of an earlier entry are not the files of the latest one.
    expect(await notReady({ ...ready, freezeHashes: async () => ({ agentFacing: EARLIER.agentFacing, scoring: EARLIER.scoring }) })).toHaveLength(2)
  })

  test('does not start on a freeze file that cannot be read as a history, or on one in which an entry was changed by hand', async () => {
    const broken = join(root, 'broken-freeze.json')
    await writeFile(broken, `${JSON.stringify({ files: {}, hash: 'frozen' })}\n`)
    await expect(notReady({ ...ready, freezeFile: broken })).rejects.toThrow('does not hold the history of a freeze')

    // The hashes of the latest entry replaced by those of other files, and its list of files left.
    const edited = join(root, 'edited-freeze.json')
    const other = group('e', 'evals/tasks/smoke/brief.md')
    await writeFile(edited, `${JSON.stringify([EARLIER, { ...LATEST, agentFacing: { hash: other.hash, files: LATEST.agentFacing.files } }], null, 2)}\n`)
    await expect(notReady({ ...ready, freezeFile: edited, freezeHashes: async () => ({ ...FROZEN, agentFacing: other }) })).rejects.toThrow('is not the hash of the files the entry lists')
  })

  test('says that there are uncommitted changes, and which', async () => {
    const reasons = await notReady({ ...ready, uncommitted: async () => [' M evals/src/arms.ts', '?? evals/tasks/ny/brief.md'] })
    expect(reasons).toHaveLength(1)
    expect(reasons[0]).toContain('uncommitted')
    expect(reasons[0]).toContain('evals/src/arms.ts')
  })

  test('does not count what is uncommitted under a round that is being continued, and counts everything else', async () => {
    const lines = ['?? evals/runs/runde-1/', ' M evals/runs/runde-1/manifest.json', '?? evals/runs/runde-10/', ' M evals/src/arms.ts']
    expect(await notReady({ ...ready, uncommitted: async () => lines.slice(0, 2) }, 'evals/runs/runde-1')).toEqual([])

    const reasons = await notReady({ ...ready, uncommitted: async () => lines }, 'evals/runs/runde-1')
    expect(reasons).toHaveLength(1)
    expect(reasons[0]).toContain('evals/runs/runde-10/, M evals/src/arms.ts.')
    expect(reasons[0]).not.toContain('runde-1/')
    // Without a round that is continued, everything counts.
    expect((await notReady({ ...ready, uncommitted: async () => lines }))[0]).toContain('evals/runs/runde-1/')
  })

  test('says everything that is wrong at once, and never the key', async () => {
    const reasons = await notReady({ env: {}, freezeFile: join(root, 'no-freeze.json'), freezeHashes: ready.freezeHashes, uncommitted: async () => ['?? x'] })
    expect(reasons).toHaveLength(3)
    expect((await notReady({ ...ready, uncommitted: async () => ['?? x'] })).join('\n')).not.toContain(KEY)
  })
})
