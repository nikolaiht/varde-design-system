import { expect, test } from 'vitest'
import type { ArmId } from '../src/arms.ts'
import { aggregate as aggregateWith, overlap, serializeScores } from '../src/scorer/aggregate.ts'
import type { Share } from '../src/scorer/aggregate.ts'
import { CHECK_IDS } from '../src/scorer/types.ts'
import type { CheckId, RunScore } from '../src/scorer/types.ts'
import { wilson } from '../src/scorer/wilson.ts'
import type { Outcome, RunRecord } from '../src/store.ts'

// scorer: a round as numbers. The runs here are written by hand, with tasks of both splits, and
// what is expected of them is counted by hand below. The interval of a share is the one `wilson`
// gives, which has a test of its own.

const MODEL = 'claude-fable-5-2'

/** The hash of what scores, as the numbers of these tests record it. */
const SCORING = 'hash-of-what-scores'

const aggregate = (round: string, runs: Parameters<typeof aggregateWith>[1]) => aggregateWith(round, runs, SCORING)

function record(task: string, arm: ArmId, n: number, outcome: Outcome, more: Partial<RunRecord> = {}): RunRecord {
  return {
    round: 'prove',
    task,
    arm,
    n,
    outcome,
    attempts: 1,
    modelRequested: MODEL,
    modelsReported: [MODEL],
    modelsThatWorked: [MODEL],
    sdkVersion: '0.0.0',
    claudeCodeVersion: '0.0.0',
    date: '2026-11-30',
    turns: 12,
    durationMs: 60_000,
    costUsd: 0.5,
    apiRetries: 0,
    rateLimitWaits: 0,
    mcpCalls: 0,
    skillCalls: 0,
    deniedToolCalls: 0,
    reachesOutside: [],
    workspaceHash: 'hash-of-the-workspace',
    ...more,
  }
}

/** The score of a run that fails these checks and passes the others. */
function score(task: string, failing: CheckId[] = [], consoleProblems = 0): RunScore {
  const result = (id: CheckId) => (failing.includes(id) ? { status: 'fail' as const, findings: [{ where: `pages/${task}.vue`, what: `${id} failed` }] } : { status: 'pass' as const, findings: [] })
  return {
    task,
    checks: { typecheck: result('typecheck'), build: result('build'), guardrails: result('guardrails'), a11y: result('a11y'), acceptance: result('acceptance') },
    passedAll: failing.length === 0,
    acceptance: [{ id: 'overskrift', status: failing.includes('acceptance') ? 'fail' : 'pass' }],
    report: {
      vardeComponents: 4,
      rawElements: failing.includes('guardrails') ? 2 : 0,
      guardrailFindingsByRule: failing.includes('guardrails') ? { 'no-raw-element': 2 } : {},
      consoleProblems: { count: consoleProblems, messages: consoleProblems === 0 ? [] : ['[Vue warn]: noe er galt'] },
    },
  }
}

/** What is listed of a run that was refused: nothing passed, because nothing was looked at. */
function nothing(task: string): RunScore {
  const notRun = { status: 'not_run' as const, findings: [] }
  return {
    task,
    checks: { typecheck: notRun, build: notRun, guardrails: notRun, a11y: notRun, acceptance: notRun },
    passedAll: false,
    acceptance: [],
    report: { vardeComponents: 0, rawElements: 0, guardrailFindingsByRule: {}, consoleProblems: { count: 0, messages: [] } },
  }
}

const share = (passed: number, total: number): Share => ({ passed, total, share: total === 0 ? 0 : passed / total, ...wilson(passed, total) })

/** The share of each check, in the order of the checks. */
const checks = (total: number, passed: [number, number, number, number, number]) => Object.fromEntries(CHECK_IDS.map((id, index) => [id, share(passed[index]!, total)]))

// Two development tasks and two that are held out, one run of each in each arm.
const RUNS: { record: RunRecord; score?: RunScore }[] = [
  { record: record('abonnement-oversikt', 'baseline', 1, 'completed'), score: score('abonnement-oversikt') },
  // Capped, and scored on what it left: it fails the guardrails.
  { record: record('dataforbruk', 'baseline', 1, 'capped'), score: score('dataforbruk', ['guardrails']) },
  // Refused. What its files would have scored says nothing of it.
  { record: record('faktura-liste', 'baseline', 1, 'refused'), score: score('faktura-liste') },
  // The harness failed: left out of every share.
  { record: record('tjenester', 'baseline', 1, 'infra_error', { attempts: 3, modelsReported: [] }) },
  { record: record('abonnement-oversikt', 'agent-layer', 1, 'completed'), score: score('abonnement-oversikt') },
  { record: record('dataforbruk', 'agent-layer', 1, 'completed'), score: score('dataforbruk') },
  { record: record('faktura-liste', 'agent-layer', 1, 'completed'), score: score('faktura-liste') },
  { record: record('tjenester', 'agent-layer', 1, 'completed'), score: score('tjenester', ['a11y', 'acceptance'], 2) },
]

test('a round is the share of runs that passed, of all of them and of each split, in each arm', () => {
  expect(aggregate('prove', RUNS)).toEqual({
    round: 'prove',
    scoringHash: SCORING,
    excluded: [{ task: 'tjenester', arm: 'baseline', n: 1, outcome: 'infra_error' }],
    modelMismatches: [],
    reachesOutside: [],
    arms: {
      baseline: {
        // Three runs count: the refused one as a run that passed nothing.
        all: { passedAll: share(1, 3), checks: checks(3, [2, 2, 1, 2, 2]) },
        dev: { passedAll: share(1, 2), checks: checks(2, [2, 2, 1, 2, 2]) },
        heldOut: { passedAll: share(0, 1), checks: checks(1, [0, 0, 0, 0, 0]) },
      },
      'agent-layer': {
        all: { passedAll: share(3, 4), checks: checks(4, [4, 4, 4, 3, 3]) },
        dev: { passedAll: share(2, 2), checks: checks(2, [2, 2, 2, 2, 2]) },
        heldOut: { passedAll: share(1, 2), checks: checks(2, [2, 2, 2, 1, 1]) },
      },
    },
    intervalsOverlap: { all: true, dev: true, heldOut: true },
    runsWithConsoleProblems: { baseline: 0, 'agent-layer': 1 },
    // By task, then arm, then number. The run the harness failed is not among them.
    runs: [
      { ...score('abonnement-oversikt'), arm: 'agent-layer', n: 1, outcome: 'completed' },
      { ...score('abonnement-oversikt'), arm: 'baseline', n: 1, outcome: 'completed' },
      { ...score('dataforbruk'), arm: 'agent-layer', n: 1, outcome: 'completed' },
      { ...score('dataforbruk', ['guardrails']), arm: 'baseline', n: 1, outcome: 'capped' },
      { ...score('faktura-liste'), arm: 'agent-layer', n: 1, outcome: 'completed' },
      { ...nothing('faktura-liste'), arm: 'baseline', n: 1, outcome: 'refused' },
      { ...score('tjenester', ['a11y', 'acceptance'], 2), arm: 'agent-layer', n: 1, outcome: 'completed' },
    ],
  })
})

test('the same runs in another order are the same bytes, with nothing of when or where they were scored', () => {
  const inOrder = serializeScores(aggregate('prove', RUNS))
  const shuffled = [RUNS[5]!, RUNS[2]!, RUNS[7]!, RUNS[0]!, RUNS[3]!, RUNS[6]!, RUNS[1]!, RUNS[4]!]

  expect(serializeScores(aggregate('prove', shuffled))).toBe(inOrder)
  expect(serializeScores(aggregate('prove', [...RUNS].reverse()))).toBe(inOrder)
  expect(inOrder.endsWith('}\n')).toBe(true)
  // The numbers say what scored them, and that is all that is another when what scores is.
  expect(serializeScores(aggregateWith('prove', RUNS, 'another-hash'))).toBe(inOrder.replace(`"scoringHash": "${SCORING}"`, '"scoringHash": "another-hash"'))
  expect(inOrder).toContain(`"scoringHash": "${SCORING}"`)
  // What a run took and cost, and when it was made, is in its record and not in the scores.
  expect(inOrder).not.toMatch(/durationMs|costUsd|date|turns|2026-11-30/)
})

test('two intervals overlap when they share a point, the one they touch in among them', () => {
  expect(overlap({ low: 0.2, high: 0.5 }, { low: 0.5, high: 0.8 })).toBe(true)
  expect(overlap({ low: 0.5, high: 0.8 }, { low: 0.2, high: 0.5 })).toBe(true)
  expect(overlap({ low: 0.2, high: 0.5 }, { low: 0.51, high: 0.8 })).toBe(false)
  expect(overlap({ low: 0.51, high: 0.8 }, { low: 0.2, high: 0.5 })).toBe(false)
  expect(overlap({ low: 0.1, high: 0.9 }, { low: 0.4, high: 0.5 })).toBe(true)
})

test('the intervals of the two arms do not overlap when one passes every run of many and the other none', () => {
  const many = (arm: ArmId, failing: CheckId[]) => Array.from({ length: 20 }, (_, index) => ({ record: record('dataforbruk', arm, index + 1, 'completed'), score: score('dataforbruk', failing) }))
  const scores = aggregate('prove', [...many('baseline', ['acceptance']), ...many('agent-layer', [])])

  expect(scores.arms.baseline.dev.passedAll.high).toBeLessThan(scores.arms['agent-layer'].dev.passedAll.low)
  // No held-out task was run, so nothing is known of them: each interval is the whole of 0 to 1.
  expect(scores.intervalsOverlap).toEqual({ all: false, dev: false, heldOut: true })
  expect(scores.arms.baseline.heldOut.passedAll).toEqual({ passed: 0, total: 0, share: 0, low: 0, high: 1 })
})

test('the task the harness is tried on counts among all the runs of its round, and in neither split', () => {
  const scores = aggregate('pilot', [{ record: record('smoke', 'baseline', 1, 'completed', { round: 'pilot' }), score: score('smoke') }])
  expect(scores.arms.baseline.all.passedAll).toEqual(share(1, 1))
  expect(scores.arms.baseline.dev.passedAll.total).toBe(0)
  expect(scores.arms.baseline.heldOut.passedAll.total).toBe(0)
})

test('a run whose answers came from another model is named, and one from a dated name of the model is not', () => {
  const scores = aggregate('prove', [
    { record: record('dataforbruk', 'baseline', 1, 'completed', { modelsReported: [`${MODEL}-20261101`] }), score: score('dataforbruk') },
    { record: record('dataforbruk', 'agent-layer', 1, 'infra_error', { modelsReported: [MODEL, 'claude-other-1'] }) },
  ])
  expect(scores.modelMismatches).toEqual([{ task: 'dataforbruk', arm: 'agent-layer', n: 1, outcome: 'infra_error', modelRequested: MODEL, modelsReported: [MODEL, 'claude-other-1'] }])
})

test('a run whose files name something outside its workspace is listed with what they name, and counted as it was', () => {
  const found = ['pages/dataforbruk.vue: /etc/hosts?raw', 'components/dataforbruk/les.ts: ../../../**']
  const scores = aggregate('prove', [
    { record: record('dataforbruk', 'baseline', 1, 'completed', { reachesOutside: found }), score: score('dataforbruk') },
    { record: record('dataforbruk', 'agent-layer', 1, 'completed'), score: score('dataforbruk') },
  ])
  expect(scores.reachesOutside).toEqual([{ task: 'dataforbruk', arm: 'baseline', n: 1, outcome: 'completed', found }])
  expect(scores.arms.baseline.all.passedAll).toEqual(share(1, 1))
})

test('what cannot be counted is an error: a run that was not scored, a run that is there twice, a task that is none', () => {
  expect(() => aggregate('prove', [{ record: record('dataforbruk', 'baseline', 1, 'completed') }])).toThrow('dataforbruk/baseline/1 has not been scored')
  const twice = { record: record('dataforbruk', 'baseline', 1, 'completed'), score: score('dataforbruk') }
  expect(() => aggregate('prove', [twice, twice])).toThrow('dataforbruk/baseline/1 is there twice')
  expect(() => aggregate('prove', [{ record: record('finnes-ikke', 'baseline', 1, 'completed'), score: score('finnes-ikke') }])).toThrow('"finnes-ikke" is not a task')
})
