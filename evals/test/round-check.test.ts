import { expect, test } from 'vitest'
import type { ArmId } from '../src/arms.ts'
import { roundNotes, roundProblems } from '../src/scorer/score-round.ts'
import { modelMatches } from '../src/store.ts'
import type { ArmPreflight, Manifest, RunRecord } from '../src/store.ts'
import type { FreezeEntry, Frozen } from '../src/freeze.ts'

// scorer: what is wrong with a stored round before any of it is scored again. The history is
// given as it was read: that it holds together is checked where it is read, in `freeze.test.ts`. Scoring a round
// again, and the command that does it, is tried on a round that was run: `runner-round.test.ts`.

const MODEL = 'claude-fable-5-2'

const group = (hash: string, file: string) => ({ hash, files: { [file]: hash } })
/** The files as they are now, and as the latest entry of the history froze them. */
const NOW: Frozen = { agentFacing: group('what-an-agent-sees', 'evals/tasks/smoke/brief.md'), scoring: group('what-scores', 'evals/src/tasks.ts') }
const LATEST: FreezeEntry = { name: 'godkjent', date: '2026-12-01', previous: null, ...NOW }
const FREEZE = { history: [LATEST], now: NOW }

const arm: ArmPreflight = { skills: [], mcpServers: [], tools: [], instructionsLoaded: false, models: [MODEL], costUsd: 0.01, workspaceHash: 'hash-of-the-workspace' }

const MANIFEST: Manifest = {
  round: 'prove',
  date: '2026-11-30',
  model: MODEL,
  limits: { maxTurns: 40, maxMinutes: 20 },
  sdkVersion: '0.0.0',
  claudeCodeVersion: '0.0.0',
  commit: '29889e4c0ffee',
  snapshotHash: 'hash-of-the-snapshot',
  agentFacingHash: NOW.agentFacing.hash,
  arms: { baseline: { workspaceHash: 'hash-of-the-workspace' }, 'agent-layer': { workspaceHash: 'hash-of-the-workspace' } },
  tasks: ['smoke'],
  runsPerCell: 1,
  preflight: { ok: true, problems: [], claudeCodeVersion: '0.0.0', arms: { baseline: arm, 'agent-layer': arm } },
  resumed: [],
  cost: { preflightUsd: [0.01, 0.01], attemptsUsd: { 'smoke/baseline/1': [0.25], 'smoke/agent-layer/1': [0.25] }, totalUsd: 0.52 },
}

function record(arm: ArmId, more: Partial<RunRecord> = {}): RunRecord {
  return {
    round: 'prove',
    task: 'smoke',
    arm,
    n: 1,
    outcome: 'completed',
    attempts: 1,
    modelRequested: MODEL,
    modelsReported: [MODEL],
    modelsThatWorked: [MODEL],
    sdkVersion: '0.0.0',
    claudeCodeVersion: '0.0.0',
    date: '2026-11-30',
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
    ...more,
  }
}

test.each([
  [MODEL, true],
  [`${MODEL}-20261101`, true],
  [`${MODEL}-2026110`, false],
  [`${MODEL}-202611011`, false],
  [`${MODEL}-latest`, false],
  [`${MODEL}20261101`, false],
  [`${MODEL}-20261101-v2`, false],
  ['claude-fable-5', false],
  ['claude-other-1', false],
  ['', false],
])('the model "%s" is the one that was asked for: %s', (reported, matches) => {
  expect(modelMatches(MODEL, reported)).toBe(matches)
})

test('nothing is wrong with a round of the model, run with the files that are frozen, a dated name of the model among its answers', () => {
  const records = [record('baseline'), record('agent-layer', { modelsReported: [MODEL, `${MODEL}-20261101`] })]
  expect(roundProblems({ manifest: MANIFEST, records, ...FREEZE, model: MODEL })).toEqual([])
})

test('a round whose agent-facing files were never frozen is not a round of the freeze', () => {
  const problems = roundProblems({ manifest: { ...MANIFEST, agentFacingHash: 'never-frozen' }, records: [record('baseline')], ...FREEZE, model: MODEL })
  expect(problems).toEqual(['The round was run with files that were never frozen: the hash of what an agent sees in its manifest is of no entry of `evals/freeze.json`.'])
})

test('a round of an earlier entry is still a round of the freeze: what scores was fixed after it, or what an agent sees was changed and frozen again', () => {
  // A check was fixed after the round: a new entry with what an agent sees as it was.
  const fixed: FreezeEntry = { name: 'rettet-sjekk', date: '2026-12-02', previous: null, agentFacing: NOW.agentFacing, scoring: group('what-scores-now', 'evals/src/tasks.ts') }
  expect(roundProblems({ manifest: MANIFEST, records: [record('baseline')], history: [LATEST, fixed], now: fixed, model: MODEL })).toEqual([])

  // A brief was changed after the round, and frozen again: the earlier round is known by its own hash.
  const changed: FreezeEntry = { name: 'ny-brief', date: '2026-12-03', previous: null, agentFacing: group('what-an-agent-sees-now', 'evals/tasks/smoke/brief.md'), scoring: fixed.scoring }
  expect(roundProblems({ manifest: MANIFEST, records: [record('baseline')], history: [LATEST, fixed, changed], now: changed, model: MODEL })).toEqual([])
})

test('files that are not those of the latest entry are a problem of every round: something was changed and not frozen', () => {
  const scoring = roundProblems({ manifest: MANIFEST, records: [record('baseline')], history: [LATEST], now: { ...NOW, scoring: group('edited', 'evals/src/tasks.ts') }, model: MODEL })
  expect(scoring).toHaveLength(1)
  expect(scoring[0]).toContain('What scores is not what was frozen as "godkjent"')
  expect(scoring[0]).toContain('evals/src/tasks.ts')

  const seen = roundProblems({ manifest: MANIFEST, records: [record('baseline')], history: [LATEST], now: { ...NOW, agentFacing: group('edited', 'evals/tasks/smoke/brief.md') }, model: MODEL })
  expect(seen).toHaveLength(1)
  expect(seen[0]).toContain('What an agent sees is not what was frozen as "godkjent"')

  // The files of an earlier entry are not those of the latest.
  const later: FreezeEntry = { name: 'rettet-sjekk', date: '2026-12-02', previous: null, agentFacing: NOW.agentFacing, scoring: group('what-scores-now', 'evals/src/tasks.ts') }
  expect(roundProblems({ manifest: MANIFEST, records: [record('baseline')], history: [LATEST, later], now: NOW, model: MODEL })).toHaveLength(1)
})

test('a round that is superseded is held to the entry it was run under, and to nothing there is now: not the files, not the model', () => {
  const superseded: Manifest = { ...MANIFEST, model: 'claude-other-1', superseded: { date: '2026-12-02', reason: 'Sandkassen stoppet hver kommando.' } }
  const records = [record('baseline', { modelRequested: 'claude-other-1', modelsReported: ['claude-other-1'], modelsThatWorked: ['claude-other-1'] })]
  const later: FreezeEntry = { name: 'freeze-2', date: '2026-12-02', previous: null, agentFacing: group('what-an-agent-sees-now', 'evals/src/runner/env.ts'), scoring: group('what-scores-now', 'evals/src/tasks.ts') }
  // The files have been changed and frozen again since, and something is changed again and not frozen.
  expect(roundProblems({ manifest: superseded, records, history: [LATEST, later], now: { ...later, scoring: group('edited', 'evals/src/tasks.ts') }, model: MODEL })).toEqual([])
  // The same round without the mark is held to all of it.
  expect(roundProblems({ manifest: { ...superseded, superseded: undefined } as Manifest, records, history: [LATEST, later], now: later, model: MODEL }).length).toBeGreaterThan(0)
  // What it was run under still has to be an entry of the history.
  expect(roundProblems({ manifest: { ...superseded, agentFacingHash: 'never-frozen' }, records, history: [LATEST, later], now: later, model: MODEL })).toEqual([
    'The round was run with files that were never frozen: the hash of what an agent sees in its manifest is of no entry of `evals/freeze.json`.',
  ])
})

test('a history with no entry is a problem by itself', () => {
  expect(roundProblems({ manifest: MANIFEST, records: [record('baseline')], history: [], now: NOW, model: MODEL })).toEqual(['Nothing has been frozen: `evals/freeze.json` has no entry.'])
})

test('a run that another model answered in is no problem while it is in no share: one the harness set aside, and one that ended in a refusal', () => {
  const aside = [record('baseline'), record('agent-layer', { outcome: 'infra_error', modelsReported: [MODEL, 'claude-other-1'] })]
  expect(roundProblems({ manifest: MANIFEST, records: aside, ...FREEZE, model: MODEL })).toEqual([])

  const refused = [record('baseline'), record('agent-layer', { outcome: 'refused', modelsReported: [MODEL, 'claude-other-1'] })]
  expect(roundProblems({ manifest: MANIFEST, records: refused, ...FREEZE, model: MODEL })).toEqual([])
})

test('a run that another model did work in is a model mismatch when it is counted at all, also as a refusal', () => {
  const worked = { modelsReported: [MODEL, 'claude-other-1'], modelsThatWorked: [MODEL, 'claude-other-1'] }
  expect(roundProblems({ manifest: MANIFEST, records: [record('baseline'), record('agent-layer', { outcome: 'infra_error', ...worked })], ...FREEZE, model: MODEL })).toEqual([])
  for (const outcome of ['refused', 'completed', 'capped'] as const) {
    expect(roundProblems({ manifest: MANIFEST, records: [record('baseline'), record('agent-layer', { outcome, ...worked })], ...FREEZE, model: MODEL })).toEqual([
      `Model mismatch in smoke/agent-layer/1: another model than "claude-fable-5-2" did work in it ("claude-other-1"), and it is counted as a \`${outcome}\` run all the same.`,
    ])
  }
})

test('a run whose files name something outside its workspace is no problem of the round, and is said, so that its files are read', () => {
  const records = [record('baseline'), record('agent-layer', { reachesOutside: ['pages/smoke.vue: /etc/hosts?raw', 'components/smoke/les.ts: ../../../**'] })]
  expect(roundProblems({ manifest: MANIFEST, records, ...FREEZE, model: MODEL })).toEqual([])
  expect(roundNotes(records)).toEqual([
    'smoke/agent-layer/1 wrote files that name something outside its workspace: pages/smoke.vue: /etc/hosts?raw; components/smoke/les.ts: ../../../**. Read its `files/` before it is committed: a build may have read what they name.',
  ])
  expect(roundNotes([record('baseline')])).toEqual([])
})

test.each(['completed', 'capped'] as const)('a run that another model answered in and that is counted as `%s` is a model mismatch, named by its task, arm and number', (outcome) => {
  const records = [record('baseline'), record('agent-layer', { outcome, modelsReported: [MODEL, 'claude-other-1'] })]
  expect(roundProblems({ manifest: MANIFEST, records, ...FREEZE, model: MODEL })).toEqual([
    `Model mismatch in smoke/agent-layer/1: it asked for "claude-fable-5-2", was answered by "claude-other-1", and is counted as a \`${outcome}\` run all the same.`,
  ])
})

test('a round of another model than the eval is of is said to be, and so is a run that asked for another than its round', () => {
  const other = roundProblems({ manifest: { ...MANIFEST, model: 'claude-other-1' }, records: [record('baseline', { modelRequested: 'claude-other-1', modelsReported: ['claude-other-1'], modelsThatWorked: ['claude-other-1'] })], ...FREEZE, model: MODEL })
  expect(other).toEqual(['The round was run with the model "claude-other-1", and the eval is of "claude-fable-5-2".'])

  const one = roundProblems({ manifest: MANIFEST, records: [record('baseline', { modelRequested: 'claude-other-1', modelsReported: ['claude-other-1'], modelsThatWorked: ['claude-other-1'] })], ...FREEZE, model: MODEL })
  expect(one).toEqual(['Model mismatch in smoke/baseline/1: it asked for "claude-other-1", and the round is of "claude-fable-5-2".'])
})
