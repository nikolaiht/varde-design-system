import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, test } from 'vitest'
import type { ArmId } from '../src/arms.ts'
import { RENDERED, renderHash, renderRound } from '../src/render.ts'
import type { Rendered, RenderedRun } from '../src/render.ts'
import type { CheckStatus, RunScore } from '../src/scorer/index.ts'
import { createSnapshot } from '../src/snapshot.ts'
import { runDir, serializeManifest, serializeRunRecord, serializeRunScore, STORED } from '../src/store.ts'
import type { ArmPreflight, Manifest, Outcome, RunRecord } from '../src/store.ts'

// render: a small stored round, made here from the fixtures of the smoke task, written as static
// files. No agent is started and nothing is scored: the scores are written by hand, since
// rendering reads one thing of a score, whether the run built. The packages are built before
// these tests run: `pnpm build` at the root.

const REFERENCE = fileURLToPath(new URL('../tasks/smoke/reference', import.meta.url))
const FAILS_BUILD = fileURLToPath(new URL('../fixtures/smoke/fail-build', import.meta.url))

const MODEL = 'claude-opus-5-5'
const ROUND = 'prove'

let root: string
let dir: string
let out: string
let first: RenderedRun[]

const arm: ArmPreflight = { skills: [], mcpServers: [], tools: [], instructionsLoaded: false, models: [MODEL], costUsd: 0, workspaceHash: 'hash-of-the-workspace' }

function record(armId: ArmId, n: number, outcome: Outcome): RunRecord {
  return {
    round: ROUND,
    task: 'smoke',
    arm: armId,
    n,
    outcome,
    attempts: 1,
    modelRequested: MODEL,
    modelsReported: [MODEL],
    modelsThatWorked: [MODEL],
    sdkVersion: '0.0.0',
    claudeCodeVersion: '0.0.0',
    date: '2026-12-01',
    turns: 3,
    durationMs: 1234,
    costUsd: 0.25,
    apiRetries: 0,
    rateLimitWaits: 0,
    mcpCalls: 0,
    skillCalls: 0,
    deniedToolCalls: 0,
    reachesOutside: [],
    workspaceHash: 'hash-of-the-workspace',
  }
}

/** A score that says one thing: how the build went. */
function score(build: CheckStatus): RunScore {
  const result = (status: CheckStatus) => ({ status, findings: status === 'fail' ? [{ where: 'nuxt build', what: 'It did not build.' }] : [] })
  const after = build === 'pass' ? 'pass' : 'not_run'
  return {
    task: 'smoke',
    checks: { typecheck: result('pass'), build: result(build), guardrails: result('pass'), a11y: result(after), acceptance: result(after) },
    passedAll: build === 'pass',
    acceptance: [],
    report: { vardeComponents: 0, rawElements: 0, guardrailFindingsByRule: {}, consoleProblems: { count: 0, messages: [] } },
  }
}

/** Stores a run: its record, its files when it has any, and its score when it was scored. */
async function store(armId: ArmId, n: number, outcome: Outcome, files?: string, build?: CheckStatus): Promise<void> {
  const at = runDir(dir, 'smoke', armId, n)
  await mkdir(join(at, STORED.files), { recursive: true })
  await writeFile(join(at, STORED.run), serializeRunRecord(record(armId, n, outcome)))
  if (files !== undefined) await cp(files, join(at, STORED.files), { recursive: true })
  if (build !== undefined) await writeFile(join(at, STORED.score), serializeRunScore(score(build)))
}

const to = (armId: ArmId, n: number): string => runDir(join(out, ROUND), 'smoke', armId, n)
const there = (path: string): Promise<boolean> => stat(path).then(() => true, () => false)
const statusOf = (runs: RenderedRun[], armId: ArmId, n: number): string | undefined => runs.find((run) => run.arm === armId && run.n === n)?.status

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-render-test-'))
  dir = join(root, 'runs', ROUND)
  out = join(root, 'public', 'runs')
  const snapshot = await createSnapshot(join(dir, STORED.snapshot))
  const manifest: Manifest = {
    round: ROUND,
    date: '2026-12-01',
    model: MODEL,
    effort: 'medium',
    limits: { maxTurns: 40, maxMinutes: 20 },
    sdkVersion: '0.0.0',
    claudeCodeVersion: '0.0.0',
    commit: '29889e4c0ffee',
    snapshotHash: snapshot.hash,
    agentFacingHash: 'what-an-agent-sees',
    arms: { baseline: { workspaceHash: 'hash-of-the-workspace' }, 'agent-layer': { workspaceHash: 'hash-of-the-workspace' } },
    tasks: ['smoke'],
    runsPerCell: 3,
    preflight: { ok: true, problems: [], claudeCodeVersion: '0.0.0', arms: { baseline: arm, 'agent-layer': arm } },
    resumed: [],
    cost: { preflightUsd: [], attemptsUsd: {}, totalUsd: 0 },
  }
  await writeFile(join(dir, STORED.manifest), serializeManifest(manifest))

  // One run that built, one that did not, one whose page was never written, one the harness
  // failed, one that was never scored, and one that is not stored at all.
  await store('baseline', 1, 'completed', REFERENCE, 'pass')
  await store('baseline', 2, 'completed', FAILS_BUILD, 'fail')
  await store('baseline', 3, 'capped', undefined, 'not_run')
  await store('agent-layer', 1, 'infra_error')
  await store('agent-layer', 2, 'completed', REFERENCE)

  // Something rendered earlier of a run that has no build now is taken away.
  await mkdir(to('baseline', 2), { recursive: true })
  await writeFile(join(to('baseline', 2), 'index.html'), 'left from before')

  first = await renderRound({ dir, out })
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

test('a run that built when it was scored is rendered, and no other', () => {
  expect(first.map(({ arm: armId, n, status }) => `${armId}/${n}: ${status}`)).toEqual([
    'baseline/1: rendered',
    'baseline/2: skipped',
    'baseline/3: skipped',
    'agent-layer/1: skipped',
    'agent-layer/2: skipped',
    'agent-layer/3: skipped',
  ])
  const why = Object.fromEntries(first.map((run) => [`${run.arm}/${run.n}`, run.why]))
  expect(why['baseline/2']).toBe('The run did not build when it was scored.')
  expect(why['baseline/3']).toContain('the page was not written')
  expect(why['agent-layer/1']).toContain('`infra_error`')
  expect(why['agent-layer/2']).toContain('has no score')
  expect(why['agent-layer/3']).toBe('The run is not stored.')
})

test('a run that has no build has nothing rendered, also when something was there before', async () => {
  for (const [armId, n] of [['baseline', 2], ['baseline', 3], ['agent-layer', 1], ['agent-layer', 2], ['agent-layer', 3]] as const) expect(await there(to(armId, n)), `${armId}/${n}`).toBe(false)
})

test('the rendered run is the application at the path of the run, and says what it was rendered from', async () => {
  const at = to('baseline', 1)
  const base = `/runs/${ROUND}/smoke/baseline/1/`
  const rendered = JSON.parse(await readFile(join(at, RENDERED), 'utf8')) as Rendered
  expect(rendered).toEqual({ hash: await renderHash(join(runDir(dir, 'smoke', 'baseline', 1), STORED.files), JSON.parse(await readFile(join(dir, STORED.manifest), 'utf8')).snapshotHash, base), base, page: 'smoke/' })

  const page = await readFile(join(at, 'smoke', 'index.html'), 'utf8')
  // Every file the page asks for is under the path of the run.
  expect(page).toContain(`baseURL:"${base}"`)
  const asked = [...page.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]!)
  expect(asked.length).toBeGreaterThan(0)
  for (const address of asked) expect(address.startsWith(`${base}_nuxt/`), address).toBe(true)
  for (const address of asked) expect(await there(join(at, address.slice(base.length))), address).toBe(true)
})

test('the page of the task renders in the browser, so the scenario is read from the address there', async () => {
  const page = await readFile(join(to('baseline', 1), 'smoke', 'index.html'), 'utf8')
  // Nothing was rendered into it on the server: there is no markup of the default scenario for the browser to keep.
  expect(page).toContain('data-ssr="false"')
  expect(page).toContain('<div id="__nuxt"></div>')
  expect(page).not.toContain('Varsler</h1>')
})

test('nothing of the round is changed by rendering it, and nothing is left beside what was rendered', async () => {
  expect(await there(join(runDir(dir, 'smoke', 'baseline', 1), STORED.files, '.output'))).toBe(false)
  expect(await there(join(runDir(dir, 'smoke', 'baseline', 1), STORED.files, 'node_modules'))).toBe(false)
  expect(await there(`${to('baseline', 1)}.rendering`)).toBe(false)
})

test('a run is not rendered again while its files are the same, and is when a file of it, or the path it is served from, is another', async () => {
  const marker = join(to('baseline', 1), RENDERED)
  const before = (await stat(marker)).mtimeMs
  const again = await renderRound({ dir, out })
  expect(statusOf(again, 'baseline', 1)).toBe('cached')
  expect((await stat(marker)).mtimeMs).toBe(before)

  // Served from another path: every address in it would be wrong.
  const moved = await renderRound({ dir, out, base: '/varde/' })
  expect(statusOf(moved, 'baseline', 1)).toBe('rendered')
  expect(await readFile(join(to('baseline', 1), 'smoke', 'index.html'), 'utf8')).toContain(`baseURL:"/varde/runs/${ROUND}/smoke/baseline/1/"`)

  // A file of the run is another.
  const page = join(runDir(dir, 'smoke', 'baseline', 1), STORED.files, 'pages', 'smoke.vue')
  await writeFile(page, `${await readFile(page, 'utf8')}\n<!-- changed -->\n`)
  const changed = await renderRound({ dir, out, base: '/varde/' })
  expect(statusOf(changed, 'baseline', 1)).toBe('rendered')
  expect(statusOf(await renderRound({ dir, out, base: '/varde/' }), 'baseline', 1)).toBe('cached')
})

test('a run that built when it was scored and cannot be generated now is said to have failed, with what was said, and has nothing rendered', async () => {
  // The score says it built, and the files do not.
  await store('agent-layer', 3, 'completed', FAILS_BUILD, 'pass')
  const runs = await renderRound({ dir, out, base: '/varde/' })
  const failed = runs.find((run) => run.arm === 'agent-layer' && run.n === 3)
  expect(failed?.status).toBe('failed')
  expect(failed?.why).toContain('`nuxt generate` ended with the exit code')
  expect(await there(to('agent-layer', 3))).toBe(false)
  // The others are as they were.
  expect(statusOf(runs, 'baseline', 1)).toBe('cached')
})

test('a base that is not a path with a slash at both ends is refused', async () => {
  await expect(renderRound({ dir, out, base: 'varde' })).rejects.toThrow('not a path with a slash at both ends')
})
