import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { loadRounds } from '../data/rounds'
import type { RoundsData, RoundView, Share } from '../data/rounds'
import { failedRuns, headlineRound, headlineSentences, overlapSentence, passedOf, shareLine, workSentence } from '../utils/evalText'
import { parseInline, parseWriteUp } from '../utils/markdown'
import { EVALS } from './stored'

// The reader of the stored rounds and the sentences made from them, on rounds that are not the
// ones of the repository: a small round with what the stored ones lack. It has other numbers of
// runs in each arm, a run that did not build, a run that stopped at a limit, a run the harness
// failed and a run that was never started; beside it are a round that was set aside and a trial
// of the harness. They are made here from the fixtures of the harness, `evals/fixtures`, and no
// browser is used.

const FIXTURES = join(EVALS, 'fixtures', 'smoke')
const MODEL = 'claude-test-1'

let root: string
let data: RoundsData
let withFiles: RoundsData

const arm = { skills: [], mcpServers: [], tools: [], instructionsLoaded: false, models: [MODEL], costUsd: 0, workspaceHash: 'w' }

function manifest(round: string, task: string, more: object = {}) {
  return {
    round,
    date: '2026-11-30',
    model: MODEL,
    effort: 'medium',
    limits: { maxTurns: 40, maxMinutes: 20 },
    sdkVersion: '0.0.0',
    claudeCodeVersion: '0.0.0',
    commit: 'c0ffee',
    snapshotHash: 's',
    agentFacingHash: 'a',
    arms: { baseline: { workspaceHash: 'w' }, 'agent-layer': { workspaceHash: 'w' } },
    tasks: [task],
    runsPerCell: 3,
    preflight: { ok: true, problems: [], claudeCodeVersion: '0.0.0', arms: { baseline: arm, 'agent-layer': arm } },
    resumed: [],
    cost: { preflightUsd: [], attemptsUsd: {}, totalUsd: 0 },
    ...more,
  }
}

const result = (status: string, what?: string) => ({ status, findings: what === undefined ? [] : [{ where: 'nuxt build', what }] })

function score(task: string, checks: Record<string, string>, acceptance: { id: string; status: string }[] = []) {
  const all = { typecheck: 'pass', build: 'pass', guardrails: 'pass', a11y: 'pass', acceptance: 'pass', ...checks }
  return {
    task,
    checks: Object.fromEntries(Object.entries(all).map(([id, status]) => [id, result(status, status === 'fail' ? `The check ${id} found this.` : undefined)])),
    passedAll: Object.values(all).every((status) => status === 'pass'),
    acceptance,
    report: { vardeComponents: 0, rawElements: 0, guardrailFindingsByRule: {}, consoleProblems: { count: 0, messages: [] } },
  }
}

interface Stored {
  outcome: string
  turns: number
  seconds: number
  usd: number
  files?: string
  score?: object
  rendered?: boolean
}

function store(round: string, task: string, armId: string, n: number, run: Stored): void {
  const at = join(root, 'runs', round, task, armId, String(n))
  mkdirSync(join(at, 'files'), { recursive: true })
  writeFileSync(
    join(at, 'run.json'),
    JSON.stringify({
      round,
      task,
      arm: armId,
      n,
      outcome: run.outcome,
      attempts: 1,
      modelRequested: MODEL,
      effort: 'medium',
      modelsReported: [MODEL],
      modelsThatWorked: [MODEL],
      sdkVersion: '0.0.0',
      claudeCodeVersion: '0.0.0',
      date: '2026-11-30',
      turns: run.turns,
      durationMs: run.seconds * 1000,
      costUsd: run.usd,
      apiRetries: 0,
      rateLimitWaits: 0,
      mcpCalls: armId === 'agent-layer' ? 4 : 0,
      skillCalls: 0,
      deniedToolCalls: 0,
      reachesOutside: [],
      workspaceHash: 'w',
    }),
  )
  if (run.files !== undefined) cpSync(run.files, join(at, 'files'), { recursive: true })
  if (run.score !== undefined) writeFileSync(join(at, 'score.json'), JSON.stringify(run.score))
  if (run.rendered) {
    const to = join(root, 'rendered', round, task, armId, String(n))
    mkdirSync(to, { recursive: true })
    writeFileSync(join(to, 'render.json'), JSON.stringify({ hash: 'h', base: `/runs/${round}/${task}/${armId}/${n}/`, page: `${task}/` }))
  }
}

/** A share with an interval no formula gives: what is stored is what is shown. */
const share = (passed: number, total: number, low: number, high: number): Share => ({ passed, total, share: total === 0 ? 0 : passed / total, low, high })
const rates = (all: Share) => ({ passedAll: all, checks: { typecheck: all, build: all, guardrails: all, a11y: all, acceptance: all } })

const STORED_ARMS = {
  baseline: { all: rates(share(1, 3, 0.1111, 0.7777)), dev: rates(share(1, 3, 0.1111, 0.7777)), heldOut: rates(share(0, 0, 0, 1)) },
  'agent-layer': { all: rates(share(1, 1, 0.2222, 0.9999)), dev: rates(share(1, 1, 0.2222, 0.9999)), heldOut: rates(share(0, 0, 0, 1)) },
}

test.beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'varde-site-rounds-'))

  // A round of the eval, of one development task, with three runs asked for in each arm.
  mkdirSync(join(root, 'runs', 'prove-2'), { recursive: true })
  writeFileSync(join(root, 'runs', 'prove-2', 'manifest.json'), JSON.stringify(manifest('prove-2', 'familie')))
  writeFileSync(
    join(root, 'runs', 'prove-2', 'scores.json'),
    JSON.stringify({ round: 'prove-2', scoringHash: 'x', excluded: [{ task: 'familie', arm: 'agent-layer', n: 2, outcome: 'infra_error' }], modelMismatches: [], reachesOutside: [], arms: STORED_ARMS, intervalsOverlap: { all: true, dev: true, heldOut: true }, runsWithConsoleProblems: { baseline: 0, 'agent-layer': 0 }, runs: [] }),
  )
  store('prove-2', 'familie', 'baseline', 1, { outcome: 'completed', turns: 10, seconds: 100, usd: 0.5, files: join(EVALS, 'tasks', 'smoke', 'reference'), score: score('familie', {}), rendered: true })
  store('prove-2', 'familie', 'baseline', 2, { outcome: 'completed', turns: 20, seconds: 200, usd: 0.25, files: join(FIXTURES, 'fail-build'), score: score('familie', { build: 'fail', a11y: 'not_run', acceptance: 'not_run' }) })
  store('prove-2', 'familie', 'baseline', 3, { outcome: 'capped', turns: 60, seconds: 900, usd: 0, files: join(FIXTURES, 'fail-acceptance'), score: score('familie', { acceptance: 'fail' }, [{ id: 'heading', status: 'pass' }, { id: 'add', status: 'fail' }]) })
  store('prove-2', 'familie', 'agent-layer', 1, { outcome: 'completed', turns: 8, seconds: 50, usd: 0.4, files: join(EVALS, 'tasks', 'smoke', 'reference'), score: score('familie', {}), rendered: true })
  store('prove-2', 'familie', 'agent-layer', 2, { outcome: 'infra_error', turns: 0, seconds: 1, usd: 0 })
  // `agent-layer/3` was never started: the round stopped at its budget.

  // The same round as it was first run, set aside.
  mkdirSync(join(root, 'runs', 'prove-1'), { recursive: true })
  writeFileSync(join(root, 'runs', 'prove-1', 'manifest.json'), JSON.stringify(manifest('prove-1', 'familie', { date: '2026-11-29', superseded: { date: '2026-11-30', reason: 'The brief named the wrong function.' } })))
  writeFileSync(
    join(root, 'runs', 'prove-1', 'scores.json'),
    JSON.stringify({ round: 'prove-1', scoringHash: 'x', excluded: [], modelMismatches: [], reachesOutside: [], arms: STORED_ARMS, intervalsOverlap: { all: false, dev: false, heldOut: true }, runsWithConsoleProblems: { baseline: 0, 'agent-layer': 0 }, runs: [] }),
  )

  // A trial of the harness, later than both, scored, and not superseded.
  mkdirSync(join(root, 'runs', 'trial-1'), { recursive: true })
  writeFileSync(join(root, 'runs', 'trial-1', 'manifest.json'), JSON.stringify(manifest('trial-1', 'smoke', { date: '2026-12-01', runsPerCell: 1 })))
  writeFileSync(
    join(root, 'runs', 'trial-1', 'scores.json'),
    JSON.stringify({ round: 'trial-1', scoringHash: 'x', excluded: [], modelMismatches: [], reachesOutside: [], arms: STORED_ARMS, intervalsOverlap: { all: true, dev: true, heldOut: true }, runsWithConsoleProblems: { baseline: 0, 'agent-layer': 0 }, runs: [] }),
  )
  store('trial-1', 'smoke', 'baseline', 1, { outcome: 'completed', turns: 5, seconds: 30, usd: 0.1, score: score('smoke', {}) })

  const places = { evals: EVALS, runs: join(root, 'runs'), rendered: join(root, 'rendered') }
  data = await loadRounds(places)
  withFiles = await loadRounds(places, 'familie')
})

test.afterAll(() => {
  rmSync(root, { recursive: true, force: true })
})

const roundOf = (name: string): RoundView => data.rounds.find((round) => round.name === name)!
const runOf = (rounds: RoundsData, armId: string, n: number) => rounds.rounds.find((round) => round.name === 'prove-2')!.runs.find((run) => run.arm === armId && run.n === n)!

test('every stored round is read, with what its manifest says of it: superseded or not, a trial or not', () => {
  expect(data.rounds.map((round) => round.name)).toEqual(['prove-1', 'prove-2', 'trial-1'])
  expect(roundOf('prove-1').superseded).toEqual({ date: '2026-11-30', reason: 'The brief named the wrong function.' })
  expect(roundOf('prove-2').superseded).toBeUndefined()
  expect(data.rounds.map((round) => round.harness)).toEqual([false, false, true])
  expect(roundOf('prove-2')).toMatchObject({ date: '2026-11-30', model: MODEL, effort: 'medium', runsPerCell: 3, tasks: ['familie'] })
  expect(data.tasks.map((task) => `${task.id}: ${task.title} (${task.split})`)).toEqual(['smoke: Varsler (harness)', 'familie: Del data med familien (dev)'])
  expect(data.tasks[0]!.scenarios.map((scenario) => scenario.id)).toEqual(['default', 'on'])
})

test('the headline is of the round of the eval that is scored and not superseded: never a superseded round, never a trial', () => {
  expect(headlineRound(data.rounds)?.name).toBe('prove-2')
  expect(headlineRound(data.rounds.filter((round) => round.name !== 'prove-2'))).toBeUndefined()
})

test('a share is passed on as it is stored, with its counts and its interval, and is not worked out again', () => {
  expect(roundOf('prove-2').scores?.arms).toEqual(STORED_ARMS)
  expect(roundOf('prove-2').scores?.intervalsOverlap).toEqual({ all: true, dev: true, heldOut: true })
  expect(shareLine(STORED_ARMS.baseline.all.passedAll)).toBe('1 of 3 (33 %), interval 11 % to 78 %')
  expect(shareLine(STORED_ARMS.baseline.heldOut.passedAll)).toBe('No run was counted')
})

test('the turns, the time and the cost of an arm are of the runs that say something of the agent, with how many they are', () => {
  const { baseline, 'agent-layer': withLayer } = roundOf('prove-2').work
  expect(baseline.turns).toEqual({ n: 3, mean: 30, median: 20 })
  expect(baseline.seconds).toEqual({ n: 3, mean: 400, median: 200 })
  expect(baseline.usd).toEqual({ n: 3, mean: 0.25, median: 0.25 })
  // The run the harness failed, and the run that was never started, are in none of them.
  expect(withLayer.turns).toEqual({ n: 1, mean: 8, median: 8 })
  expect(withLayer.mcpCalls).toEqual({ n: 1, mean: 4, median: 4 })
  expect(roundOf('prove-1').work.baseline.turns).toEqual({ n: 0, mean: null, median: null })
})

test('every run the manifest names is there: one that was never started says so, and is counted nowhere', () => {
  expect(roundOf('prove-2').runs.map((run) => `${run.arm}/${run.n}: ${run.stored ? run.outcome : 'not stored'}`)).toEqual([
    'baseline/1: completed',
    'baseline/2: completed',
    'baseline/3: capped',
    'agent-layer/1: completed',
    'agent-layer/2: infra_error',
    'agent-layer/3: not stored',
  ])
  const cell = roundOf('prove-2').runs.filter((run) => run.arm === 'agent-layer')
  expect(passedOf(cell)).toEqual({ passed: 1, total: 1 })
  expect(passedOf(roundOf('prove-2').runs.filter((run) => run.arm === 'baseline'))).toEqual({ passed: 1, total: 3 })
  expect(failedRuns(roundOf('prove-2')).map((run) => `${run.arm}/${run.n}`)).toEqual(['baseline/2', 'baseline/3'])
})

test('a run has a frame only when it built and was rendered, and says why when it has none', () => {
  expect(runOf(data, 'baseline', 1)).toMatchObject({ frame: '/runs/prove-2/familie/baseline/1/familie/' })
  expect(runOf(data, 'baseline', 1).noFrame).toBeUndefined()

  const notBuilt = runOf(data, 'baseline', 2)
  expect(notBuilt.frame).toBeUndefined()
  expect(notBuilt.noFrame).toBe('The run did not build, so there is no screen to show.')
  expect(notBuilt.score?.checks.build).toEqual({ status: 'fail', findings: [{ where: 'nuxt build', what: 'The check build found this.' }] })

  // It built, and `render` has not been run for it here.
  expect(runOf(data, 'baseline', 3).frame).toBeUndefined()
  expect(runOf(data, 'baseline', 3).noFrame).toContain('was not rendered for this copy of the site')
  expect(runOf(data, 'agent-layer', 2).noFrame).toContain('The harness or the API failed')
  expect(runOf(data, 'agent-layer', 3).noFrame).toContain('never started')
})

test('each acceptance check of a run has the sentence the task gives it', () => {
  expect(runOf(data, 'baseline', 3).score?.acceptance).toEqual([
    { id: 'heading', status: 'pass', description: data.tasks[1]!.acceptance.find((check) => check.id === 'heading')!.description },
    { id: 'add', status: 'fail', description: data.tasks[1]!.acceptance.find((check) => check.id === 'add')!.description },
  ])
})

test('the files a run wrote are read for the page of its task, and for no other page', () => {
  expect(runOf(data, 'baseline', 2).files).toBeUndefined()
  const files = runOf(withFiles, 'baseline', 2).files!
  expect(files.map((file) => file.path)).toEqual(['pages/smoke.vue'])
  expect(files[0]!.source).toContain('<script setup lang="ts">')
  expect(runOf(withFiles, 'agent-layer', 2).files).toEqual([])
  expect(runOf(withFiles, 'agent-layer', 3).files).toBeUndefined()
})

test('the headline gives each arm its own number of runs, and no other number of runs is in it', () => {
  const sentences = headlineSentences(roundOf('prove-2'))
  // The time of a run and how often a run passed, side by side in the first sentence.
  expect(sentences[0]).toBe('In prove 2, a run with the agent layer took a median of 50 seconds against 200 seconds without it, and passed every check in 1 of 1 runs, against 1 of 3 runs without it.')
  // The same count in both arms is said as that.
  const round = roundOf('prove-2')
  const same: RoundView = { ...round, scores: { ...round.scores!, arms: { ...round.scores!.arms, baseline: round.scores!.arms['agent-layer'] } } }
  expect(headlineSentences(same)[0]).toBe('In prove 2, a run with the agent layer took a median of 50 seconds against 200 seconds without it, and passed every check as often: 1 of 1 runs with the agent layer and 1 of 1 runs without it.')
  const text = sentences.join(' ')
  expect([...text.matchAll(/\b\d+ of (\d+)\b/g)].map((match) => match[1])).toEqual(['1', '3'])
  expect([...text.matchAll(/n = (\d+)/g)].map((match) => match[1])).toEqual(['1', '3'])
  expect(text).not.toMatch(/\d of (?:20|30|60)\b/)
})

test('whether there is a difference is said as the scores say it, and never otherwise', () => {
  expect(overlapSentence(roundOf('prove-2'))).toBe(
    'The 95 % intervals of the two arms overlap (22 % to 100 % with the agent layer and 11 % to 78 % without it), so this round shows no difference in how often a screen is correct.',
  )
  expect(headlineSentences(roundOf('prove-2'))[2]).toMatch(/^How long a run took was recorded for every run, and was not an outcome named before the round\. /)
  // The same shares in a round whose scores say the intervals do not overlap.
  const apart = overlapSentence(roundOf('prove-1'))
  expect(apart).toContain('do not overlap')
  expect(apart).toContain('more often with the agent layer')
  expect(apart).not.toContain('no difference')
})

test('what is said of the work is what the medians say: fewer or more, less or more, each with its number of runs', () => {
  const round = roundOf('prove-2')
  expect(workSentence(round)).toBe('A run with the agent layer took fewer turns and less time than a run without it: a median of 8 turns and 50 seconds (n = 1), against a median of 20 turns and 200 seconds (n = 3).')
  const turned: RoundView = { ...round, work: { baseline: round.work['agent-layer'], 'agent-layer': round.work.baseline } }
  expect(workSentence(turned)).toContain('took more turns and more time than a run without it')
  expect(workSentence({ ...round, work: { baseline: round.work.baseline, 'agent-layer': round.work.baseline } })).toContain('took as many turns and as much time')
  expect(workSentence(roundOf('prove-1'))).toBe('')
})

test('a write-up is read as its title, what stands before its first section, and its sections, with lists, tables and marks inside a line', () => {
  const writeUp = parseWriteUp(
    ['# The loop', '', 'First **bold** and `code`.', 'Same paragraph.', '', '## What failed', '', '| Task | Runs |', '|---|---|', '| `familie` | 1 of 2 |', '', '- one', '- two', '  goes on', '', '1. first', '2. second', '', '### Deeper', '', 'Last.'].join('\n'),
  )
  expect(writeUp.title).toBe('The loop')
  expect(writeUp.intro).toEqual([{ type: 'paragraph', text: 'First **bold** and `code`. Same paragraph.' }])
  expect(writeUp.sections).toEqual([
    {
      heading: 'What failed',
      blocks: [
        { type: 'table', header: ['Task', 'Runs'], rows: [['`familie`', '1 of 2']] },
        { type: 'list', ordered: false, items: ['one', 'two goes on'] },
        { type: 'list', ordered: true, items: ['first', 'second'] },
        { type: 'paragraph', text: '**Deeper**' },
        { type: 'paragraph', text: 'Last.' },
      ],
    },
  ])
  expect(parseInline('First **bold** and `code`, [a page](https://example.com/x) and [a file](docs/x.md).')).toEqual([
    { text: 'First ' },
    { text: 'bold', strong: true },
    { text: ' and ' },
    { text: 'code', code: true },
    { text: ', ' },
    { text: 'a page', href: 'https://example.com/x' },
    { text: ' and ' },
    { text: 'a file (' },
    { text: 'docs/x.md', code: true },
    { text: ')' },
    { text: '.' },
  ])
})
