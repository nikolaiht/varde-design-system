import { execFile } from 'node:child_process'
import { access, copyFile, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { basename, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import type { ArmId } from '../src/arms.ts'
import { entryAfter, freeze, freezeHashes, hashOfFiles } from '../src/freeze.ts'
import { PREFLIGHT_PROMPT, runRound } from '../src/runner/index.ts'
import { aggregate, serializeScores } from '../src/scorer/aggregate.ts'
import { inShard, scoreRound } from '../src/scorer/score-round.ts'
import { readSnapshot } from '../src/snapshot.ts'
import { parseRunRecord, parseRunScore, runDir, serializeRunScore } from '../src/store.ts'
import type { Manifest } from '../src/store.ts'
import { fakeQuery, init, MODEL, result, say } from './fake-query.ts'
import type { Call, Step } from './fake-query.ts'

// runner: a round as it is run, but for the agent. The snapshot is packed and the workspaces are
// installed, as `workspace.test.ts` does, so the packages are built before this runs. The agent
// is a script that reads what a real one reads first and writes the reference solution of the
// task, and the session it reports is read off the workspace it is started in: what it says of
// its skills and instructions is what `varde init` wrote there, or did not.

/** Made to look like a key. It is none. */
const KEY = 'sk-ant-api03-PLANTED-not-a-key-0123456789'
const REFERENCE = new URL('../tasks/smoke/reference/pages/smoke.vue', import.meta.url)

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  )

const text = (path: string) => readFile(path, 'utf8').catch(() => '')

/** What a session started in this workspace would report: the skills that are in it, the servers it was given, and whether its instructions hold the section. */
async function sessionIn(call: Call): Promise<{ skills: string[]; mcp_servers: { name: string; status: string }[]; answer: string }> {
  const cwd = call.options.cwd!
  const skills = await readdir(join(cwd, '.claude', 'skills')).catch(() => [])
  const instructions = `${await text(join(cwd, 'AGENTS.md'))}\n${await text(join(cwd, 'CLAUDE.md'))}`
  return {
    skills,
    mcp_servers: Object.keys(call.options.mcpServers ?? {}).map((name) => ({ name, status: 'connected' })),
    answer: /^## Varde design system$/m.test(instructions) ? 'JA' : 'NEI',
  }
}

async function script(call: Call): Promise<Step[]> {
  const reported = await sessionIn(call)
  if (call.prompt === PREFLIGHT_PROMPT) return [init(call, reported), say(reported.answer), result({ num_turns: 1, result: reported.answer })]
  return [
    init(call, reported),
    { tool: 'Read', input: { file_path: 'README.md' } },
    // The documentation of a package, which is behind a link in `node_modules`, and the file of pnpm that names its store.
    { tool: 'Read', input: { file_path: 'node_modules/@varde/vue/README.md' } },
    { tool: 'Read', input: { file_path: join(call.options.cwd!, 'node_modules', '.modules.yaml') } },
    { tool: 'Write', input: { file_path: 'pages/smoke.vue', content: await readFile(REFERENCE, 'utf8') } },
    { tool: 'Bash', input: { command: 'pnpm typecheck' } },
    say('Skjermen er bygget.'),
    result(),
  ]
}

let root: string
let out: string
let manifest: Manifest
const fake = fakeQuery(script)

beforeAll(async () => {
  vi.stubEnv('ANTHROPIC_API_KEY', KEY)
  root = await mkdtemp(join(tmpdir(), 'varde-evals-round-'))
  out = join(root, 'runs', 'prove')
  const ran = await runRound({ query: fake.query, round: 'prove', tasks: ['smoke'], runsPerCell: 1, model: MODEL, effort: 'medium', limits: { maxTurns: 40, maxMinutes: 20 }, out, concurrency: 1 })
  expect(ran.pending).toEqual([])
  manifest = ran.manifest
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

const runs = () => fake.calls.filter((call) => call.prompt !== PREFLIGHT_PROMPT)
const armOf = (call: Call): ArmId => (Object.keys(call.options.mcpServers ?? {}).length > 0 ? 'agent-layer' : 'baseline')
const recordOf = async (arm: ArmId) => parseRunRecord(await readFile(join(runDir(out, 'smoke', arm, 1), 'run.json'), 'utf8'))

test('the preflight passes on workspaces as they are installed: only the agent-layer arm has the skill, the server and the instructions', () => {
  expect(manifest.preflight).toMatchObject({
    ok: true,
    problems: [],
    arms: {
      baseline: { skills: [], mcpServers: [], instructionsLoaded: false },
      'agent-layer': { skills: ['build-varde-screen'], mcpServers: [{ name: 'varde', status: 'connected' }], instructionsLoaded: true },
    },
  })
})

test('every run is given the pnpm of the starter where corepack looks for it, and is told to fetch nothing', () => {
  for (const call of fake.calls) expect(call.options.env).toMatchObject({ COREPACK_HOME: expect.stringContaining('varde-evals-corepack-'), COREPACK_ENABLE_NETWORK: '0' })
  expect(new Set(fake.calls.map((call) => call.options.env!.COREPACK_HOME)).size).toBe(1)
})

test('the round records the effort its sessions were started with, in its manifest and in every run', async () => {
  expect(manifest.effort).toBe('medium')
  for (const call of fake.calls) expect(call.options.effort).toBe('medium')
  for (const arm of ['baseline', 'agent-layer'] as const) expect((await recordOf(arm)).effort).toBe('medium')
})

test('the manifest says what every session of the round said it cost', () => {
  expect(manifest.cost).toEqual({ preflightUsd: [0.25, 0.25], attemptsUsd: { 'smoke/baseline/1': [0.25], 'smoke/agent-layer/1': [0.25] }, totalUsd: 1 })
  expect(manifest.resumed).toEqual([])
})

test('the agent-layer arm is given the server `varde init` wrote to `.mcp.json`, and the baseline none', () => {
  const servers = Object.fromEntries(runs().map((call) => [armOf(call), call.options.mcpServers]))
  expect(servers).toEqual({ baseline: {}, 'agent-layer': { varde: { command: 'node', args: ['node_modules/@varde/agent/dist/cli.js', 'mcp'], alwaysLoad: true } } })
})

test('the manifest says what the round was run with: the snapshot that is stored with it, the commit, and the workspace of each arm', async () => {
  const snapshot = await readSnapshot(join(out, 'snapshot'))
  expect(manifest.snapshotHash).toBe(snapshot.hash)
  expect(manifest.commit).toMatch(/^[0-9a-f]{40}$/)
  // What an agent sees, of the files that are frozen, as it was when the round was run.
  expect(manifest.agentFacingHash).toBe((await freezeHashes()).agentFacing.hash)
  expect(manifest.arms.baseline.workspaceHash).toMatch(/^[0-9a-f]{64}$/)
  expect(manifest.arms['agent-layer'].workspaceHash).not.toBe(manifest.arms.baseline.workspaceHash)

  // A run starts in the workspace of its arm with the data of its task, which the one of the preflight lacks.
  const baseline = await recordOf('baseline')
  expect(baseline.workspaceHash).toMatch(/^[0-9a-f]{64}$/)
  expect(baseline.workspaceHash).not.toBe(manifest.arms.baseline.workspaceHash)
})

test('a run reads the workspace, its packages behind their links, writes its page and runs a script, with nothing refused', async () => {
  for (const arm of ['baseline', 'agent-layer'] as const) {
    expect(await recordOf(arm)).toMatchObject({ outcome: 'completed', attempts: 1, deniedToolCalls: 0, modelsReported: [MODEL] })
    expect(await readFile(join(runDir(out, 'smoke', arm, 1), 'files', 'pages', 'smoke.vue'), 'utf8')).toBe(await readFile(REFERENCE, 'utf8'))
  }
})

test('nothing that is stored says where the round was run or by whom, the file of pnpm that names its store among it', async () => {
  const events = await readFile(join(runDir(out, 'smoke', 'baseline', 1), 'events.jsonl'), 'utf8')
  // The file was read, and what it says of the store is there, without the home directory it is in.
  expect(events).toContain('storeDir')
  expect(events).toContain('<workspace>/node_modules/.modules.yaml')

  const secrets = [KEY, homedir(), tmpdir(), ...runs().map((call) => call.options.cwd!)]
  const user = new RegExp(`[/\\\\]${basename(homedir())}(?![\\w.-])`)
  const entries = await readdir(out, { recursive: true, withFileTypes: true })
  const files = entries.filter((entry) => entry.isFile()).map((entry) => relative(out, join(entry.parentPath, entry.name)).split(sep).join('/'))
  expect(files).toContain('manifest.json')
  for (const file of files.filter((name) => !name.endsWith('.tgz') && !name.endsWith('.png'))) {
    const stored = await readFile(join(out, file), 'utf8')
    for (const secret of secrets) expect(stored.includes(secret), `${file} holds ${secret === KEY ? 'the key' : secret}`).toBe(false)
    expect(user.test(stored), `${file} holds the name of the user in a path`).toBe(false)
  }
})

test('the stored round is scored from what is stored: a part of its runs, each with a score and a picture beside its files', async () => {
  const scored = await scoreRound({ dir: out, shard: { index: 1, of: 2 }, scoringHash: (await freezeHashes()).scoring.hash })

  // In the order of task, arm and number, the first of the two runs is the one of the agent-layer arm.
  expect(scored.runs).toEqual([{ task: 'smoke', arm: 'agent-layer', n: 1, outcome: 'completed', passedAll: true }])
  // The other run has no score yet, so the round is not written as numbers.
  expect(scored).toMatchObject({ scoresWritten: false, unscored: ['smoke/baseline/1'] })
  expect(await exists(join(out, 'scores.json'))).toBe(false)
  const dir = runDir(out, 'smoke', 'agent-layer', 1)
  expect(parseRunScore(await readFile(join(dir, 'score.json'), 'utf8'))).toMatchObject({ task: 'smoke', passedAll: true })
  expect(await exists(join(dir, 'screenshot.png'))).toBe(true)
  expect(await exists(join(runDir(out, 'smoke', 'baseline', 1), 'score.json'))).toBe(false)
})

test('the parts of a round hold every run once', () => {
  const all = ['a', 'b', 'c', 'd', 'e']
  expect(inShard(all, undefined)).toEqual(all)
  expect(inShard(all, { index: 1, of: 2 })).toEqual(['a', 'c', 'e'])
  expect(inShard(all, { index: 2, of: 2 })).toEqual(['b', 'd'])
  expect([1, 2, 3].flatMap((index) => inShard(all, { index, of: 3 })).sort()).toEqual(all)
})

// The command, as it is typed, on the round above: `--in` names the directory it is stored in, and
// `--freeze` a freeze file of the test's own, so nothing of the repository is written or needed.
// The key is not passed on: scoring calls nothing.

const EVALS = fileURLToPath(new URL('..', import.meta.url))
const run = promisify(execFile)

async function evals(args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await run(process.execPath, ['src/cli.ts', ...args], { cwd: EVALS, env: { ...process.env, ANTHROPIC_API_KEY: '' }, maxBuffer: 64 * 1024 * 1024 })
    return { code: 0, stdout, stderr }
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string }
    return { code, stdout, stderr }
  }
}

const stored = (...path: string[]) => readFile(join(out, ...path), 'utf8')

/** A group of other files than the ones there are, as an entry of a history holds it. */
const OTHER_FILES = { hash: hashOfFiles({ 'evals/src/tasks.ts': 'e'.repeat(64) }), files: { 'evals/src/tasks.ts': 'e'.repeat(64) } }

test('`pnpm evals score --round` scores the rest of the round, and writes it as numbers when every run has its score', async () => {
  const { code, stdout, stderr } = await evals(['score', '--round', 'prove', '--in', join(root, 'runs'), '--shard', '2/2'])

  expect(stderr).toContain('`scores.json` of the round "prove" was written.')
  expect(code).toBe(0)
  expect(JSON.parse(stdout)).toEqual([{ task: 'smoke', arm: 'baseline', n: 1, outcome: 'completed', passedAll: true }])

  const runs = []
  for (const arm of ['baseline', 'agent-layer'] as const) runs.push({ record: await recordOf(arm), score: parseRunScore(await stored('smoke', arm, '1', 'score.json')) })
  const scores = await stored('scores.json')
  // The numbers record what scored them: the hash of what scores, as the files are now.
  const { scoring } = await freezeHashes()
  expect(scores).toBe(serializeScores(aggregate('prove', runs, scoring.hash)))
  expect(JSON.parse(scores)).toMatchObject({
    round: 'prove',
    scoringHash: scoring.hash,
    excluded: [],
    modelMismatches: [],
    reachesOutside: [],
    arms: { baseline: { all: { passedAll: { passed: 1, total: 1, share: 1 } } }, 'agent-layer': { all: { passedAll: { passed: 1, total: 1, share: 1 } } } },
    runs: [
      { task: 'smoke', arm: 'agent-layer', n: 1, outcome: 'completed', passedAll: true },
      { task: 'smoke', arm: 'baseline', n: 1, outcome: 'completed', passedAll: true },
    ],
  })
  // Nothing of where or when it was scored.
  for (const secret of [homedir(), tmpdir(), root]) expect(scores.includes(secret)).toBe(false)
})

test('`pnpm evals score --round --check` exits 0 while the stored scores are what scoring the stored files gives, and writes nothing', async () => {
  // The history of a round that was scored again after a check was fixed: an entry with other
  // files that score, and then the files as they are now. What an agent sees is the same in both.
  const history = join(root, 'freeze.json')
  const now = await freezeHashes()
  const earlier = entryAfter([], { name: 'godkjent', date: '2026-12-01', agentFacing: now.agentFacing, scoring: OTHER_FILES })
  await writeFile(history, `${JSON.stringify([earlier], null, 2)}\n`)
  await freeze({ name: 'rettet-sjekk', date: '2026-12-02', file: history })
  // What a stored score says of the console is not held against a new scoring, which may find
  // something else there: it is changed here, in a score and in the numbers, and the check passes.
  const score = parseRunScore(await stored('smoke', 'baseline', '1', 'score.json'))
  await writeFile(join(out, 'smoke', 'baseline', '1', 'score.json'), serializeRunScore({ ...score, report: { ...score.report, consoleProblems: { count: 1, messages: ['[Vue warn]: fra en tidtaker'] } } }))
  const numbers = JSON.parse(await stored('scores.json')) as { runsWithConsoleProblems: Record<ArmId, number> }
  expect(numbers.runsWithConsoleProblems).toEqual({ baseline: 0, 'agent-layer': 0 })
  await writeFile(join(out, 'scores.json'), `${JSON.stringify({ ...numbers, runsWithConsoleProblems: { baseline: 1, 'agent-layer': 0 } }, null, 2)}\n`)
  const before = { scores: await stored('scores.json'), score: await stored('smoke', 'baseline', '1', 'score.json') }

  const { code, stdout } = await evals(['score', '--round', 'prove', '--in', join(root, 'runs'), '--freeze', history, '--check'])

  expect(JSON.parse(stdout)).toEqual({ round: 'prove', ok: true, problems: [], notes: [] })
  expect(code).toBe(0)
  expect({ scores: await stored('scores.json'), score: await stored('smoke', 'baseline', '1', 'score.json') }).toEqual(before)
})

test('`pnpm evals score --round --check` exits 1 after a stored file is edited, and says which score is no longer the one scoring gives', async () => {
  // The page one run wrote is replaced by one that the guardrails find something in.
  await copyFile(new URL('../fixtures/smoke/fail-guardrails/pages/smoke.vue', import.meta.url), join(runDir(out, 'smoke', 'agent-layer', 1), 'files', 'pages', 'smoke.vue'))

  const { code, stdout, stderr } = await evals(['score', '--round', 'prove', '--in', join(root, 'runs'), '--freeze', join(root, 'freeze.json'), '--check', '--shard', '1/2'])

  expect(JSON.parse(stdout)).toEqual({ round: 'prove', ok: false, problems: ['`score.json` of smoke/agent-layer/1 is not what scoring its stored files gives.'], notes: [] })
  expect(stderr).toContain('The round "prove" is not what is stored of it.')
  expect(code).toBe(1)
})

test('`pnpm evals score --round --check` exits 1 when the round was not scored again after what scores was changed, and when its numbers were edited', async () => {
  const scores = await stored('scores.json')
  const { scoring } = await freezeHashes()
  // The numbers as an earlier scoring left them: made with other files that score.
  await writeFile(join(out, 'scores.json'), scores.replace(scoring.hash, 'e'.repeat(64)))

  // The part that holds the run whose files are as they were stored.
  const stale = await evals(['score', '--round', 'prove', '--in', join(root, 'runs'), '--freeze', join(root, 'freeze.json'), '--check', '--shard', '2/2'])
  expect((JSON.parse(stale.stdout) as { problems: string[] }).problems).toEqual(['`scores.json` was made with other files that score than the ones there are now: the round has not been scored again since they were changed.'])
  expect(stale.code).toBe(1)

  await writeFile(join(out, 'scores.json'), scores.replace('"passed": 1', '"passed": 2'))
  const edited = await evals(['score', '--round', 'prove', '--in', join(root, 'runs'), '--freeze', join(root, 'freeze.json'), '--check', '--shard', '2/2'])
  expect((JSON.parse(edited.stdout) as { problems: string[] }).problems).toEqual(['`scores.json` is not what the stored scores of the runs give.'])
  expect(edited.code).toBe(1)
  await writeFile(join(out, 'scores.json'), scores)
})

test('`pnpm evals score --round --check` exits 1 when what an agent saw in the round was never frozen, and when the files are not those of the latest entry', async () => {
  const now = await freezeHashes()
  const other = OTHER_FILES

  // A history that has never held what the agents of this round saw. Its latest entry is not of the files as they are, either.
  const never = join(root, 'never-frozen.json')
  await writeFile(never, `${JSON.stringify([entryAfter([], { name: 'noe-annet', date: '2026-12-01', agentFacing: other, scoring: now.scoring })], null, 2)}\n`)
  const unknown = await evals(['score', '--round', 'prove', '--in', join(root, 'runs'), '--freeze', never, '--check', '--shard', '2/2'])
  const { problems } = JSON.parse(unknown.stdout) as { problems: string[] }
  expect(problems).toHaveLength(2)
  expect(problems[0]).toContain('The round was run with files that were never frozen')
  expect(problems[1]).toContain('What an agent sees is not what was frozen as "noe-annet"')
  expect(unknown.code).toBe(1)

  // The round is of an entry of the history, and something that scores was changed after the latest entry without being frozen.
  const behind = join(root, 'behind.json')
  await writeFile(behind, `${JSON.stringify([entryAfter([], { name: 'godkjent', date: '2026-12-01', agentFacing: now.agentFacing, scoring: other })], null, 2)}\n`)
  const changed = await evals(['score', '--round', 'prove', '--in', join(root, 'runs'), '--freeze', behind, '--check', '--shard', '2/2'])
  const unfrozen = (JSON.parse(changed.stdout) as { problems: string[] }).problems
  expect(unfrozen).toHaveLength(1)
  expect(unfrozen[0]).toContain('What scores is not what was frozen as "godkjent"')
  expect(changed.code).toBe(1)
})

test('a round with a run that is not stored has its stored runs scored, is not written as numbers, and does not pass a check', async () => {
  // The round as it is when it stopped before its last run was made.
  const record = join(runDir(out, 'smoke', 'baseline', 1), 'run.json')
  await rename(record, `${record}.away`)
  try {
    const scores = await stored('scores.json')
    await rm(join(out, 'scores.json'))
    const scored = await scoreRound({ dir: out, scoringHash: (await freezeHashes()).scoring.hash })
    expect(scored).toMatchObject({ runs: [{ task: 'smoke', arm: 'agent-layer', n: 1, outcome: 'completed' }], scoresWritten: false, missing: ['smoke/baseline/1'], unscored: ['smoke/baseline/1'] })
    expect(await exists(join(out, 'scores.json'))).toBe(false)
    await writeFile(join(out, 'scores.json'), scores)

    const { code, stdout } = await evals(['score', '--round', 'prove', '--in', join(root, 'runs'), '--freeze', join(root, 'freeze.json'), '--check'])
    expect((JSON.parse(stdout) as { problems: string[] }).problems).toContain('The round is not whole: smoke/baseline/1 is not stored. A round that stopped is continued with `pnpm evals round --resume prove`.')
    expect(code).toBe(1)
  } finally {
    await rename(`${record}.away`, record)
  }
})

test('`pnpm evals supersede` sets a stored round aside under another name, and a check then holds it to the entry it was run under and to nothing there is now', async () => {
  const runsDir = join(root, 'runs')
  const reason = 'Sandkassen stoppet hver kommando i begge armer.'
  const { code, stdout } = await evals(['supersede', '--round', 'prove', '--as', 'prove-1', '--reason', reason, '--in', runsDir])
  expect(code).toBe(0)
  const today = new Date().toISOString().slice(0, 10)
  expect(JSON.parse(stdout)).toEqual({ round: 'prove-1', superseded: { date: today, reason } })

  // The round is where its new name says, and says its new name wherever it says a name. Nothing else of it is changed.
  expect(await exists(out)).toBe(false)
  const renamed = join(runsDir, 'prove-1')
  const marked = JSON.parse(await readFile(join(renamed, 'manifest.json'), 'utf8')) as Manifest
  expect(marked).toEqual({ ...manifest, round: 'prove-1', superseded: { date: today, reason } })
  for (const arm of ['baseline', 'agent-layer'] as const) expect(parseRunRecord(await readFile(join(runDir(renamed, 'smoke', arm, 1), 'run.json'), 'utf8')).round).toBe('prove-1')
  await readSnapshot(join(renamed, 'snapshot'))

  // Against a history whose latest entry is of other files that score, and with a page of it edited since: neither is held against it.
  const checked = await evals(['score', '--round', 'prove-1', '--in', runsDir, '--freeze', join(root, 'behind.json'), '--check'])
  expect(JSON.parse(checked.stdout)).toEqual({ round: 'prove-1', ok: true, problems: [], notes: [`The round "prove-1" was superseded on ${today}, and is kept as it was stored, not scored again and not held to the files there are now: ${reason}`] })
  expect(checked.code).toBe(0)
  // But what an agent saw in it has to be an entry of the history, as for any round.
  const never = await evals(['score', '--round', 'prove-1', '--in', runsDir, '--freeze', join(root, 'never-frozen.json'), '--check'])
  expect((JSON.parse(never.stdout) as { problems: string[] }).problems).toEqual(['The round was run with files that were never frozen: the hash of what an agent sees in its manifest is of no entry of `evals/freeze.json`.'])

  const again = await evals(['supersede', '--round', 'prove-1', '--reason', 'En gang til.', '--in', runsDir])
  expect(again.code).toBe(1)
  expect(again.stderr).toContain('is superseded already')
})
