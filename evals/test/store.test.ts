import { expect, test } from 'vitest'
import type { CheckResult, RunScore } from '../src/scorer/index.ts'
import { parseRunScore, serializeRunScore } from '../src/store.ts'

const PASS: CheckResult = { status: 'pass', findings: [] }

const score: RunScore = {
  task: 'smoke',
  checks: {
    typecheck: PASS,
    build: PASS,
    guardrails: { status: 'fail', findings: [{ where: 'pages/smoke.vue:3:1', what: 'no-raw-element: Raw `<button>` element.' }] },
    a11y: PASS,
    acceptance: PASS,
  },
  passedAll: false,
  acceptance: [{ id: 'heading', status: 'pass' }],
  report: { vardeComponents: 3, rawElements: 1, guardrailFindingsByRule: { 'no-raw-element': 1, 'no-hardcoded-color': 2 }, consoleProblems: { count: 2, messages: ['Console warning: Hydration completed but contains mismatches.'] } },
}

test('a score is read back as it was written', () => {
  expect(parseRunScore(serializeRunScore(score))).toEqual(score)
})

test('the same score is the same bytes, however its keys were ordered', () => {
  const shuffled = {
    report: { consoleProblems: score.report.consoleProblems, guardrailFindingsByRule: { 'no-hardcoded-color': 2, 'no-raw-element': 1 }, rawElements: 1, vardeComponents: 3 },
    acceptance: score.acceptance,
    passedAll: false,
    checks: { acceptance: PASS, a11y: PASS, guardrails: score.checks.guardrails, build: PASS, typecheck: PASS },
    task: 'smoke',
  } satisfies RunScore
  const text = serializeRunScore(shuffled)
  expect(text).toBe(serializeRunScore(score))
  expect(text.endsWith('}\n')).toBe(true)
  expect(Object.keys(JSON.parse(text) as object)).toEqual(['task', 'checks', 'passedAll', 'acceptance', 'report'])
  expect(Object.keys((JSON.parse(text) as RunScore).checks)).toEqual(['typecheck', 'build', 'guardrails', 'a11y', 'acceptance'])
  expect(Object.keys((JSON.parse(text) as RunScore).report.guardrailFindingsByRule)).toEqual(['no-hardcoded-color', 'no-raw-element'])
  expect(Object.keys((JSON.parse(text) as RunScore).report)).toEqual(['vardeComponents', 'rawElements', 'guardrailFindingsByRule', 'consoleProblems'])
})

test('what is not a score is refused, when it is written and when it is read', () => {
  expect(() => serializeRunScore({ ...score, durationMs: 12 } as RunScore)).toThrow()
  expect(() => parseRunScore(JSON.stringify({ ...score, checks: { ...score.checks, a11y: undefined } }))).toThrow()
  expect(() => parseRunScore(JSON.stringify({ ...score, passedAll: 'yes' }))).toThrow()
  expect(() => parseRunScore('{}')).toThrow()
  // What the screen wrote to the console is part of every score, also when it wrote nothing.
  expect(() => parseRunScore(JSON.stringify({ ...score, report: { ...score.report, consoleProblems: undefined } }))).toThrow()
})

test('a pilot that is given no name is the next one: the number after the highest a stored pilot has', async () => {
  const { nextPilotName } = await import('../src/store.ts')
  expect(nextPilotName([])).toBe('pilot-1')
  expect(nextPilotName(['pilot-1'])).toBe('pilot-2')
  expect(nextPilotName(['pilot-1', 'pilot-3', 'runde-1', 'pilot', 'pilot-x', 'min-pilot-9'])).toBe('pilot-4')
  expect(nextPilotName(['pilot-10', 'pilot-9'])).toBe('pilot-11')
})

test('a round and a run that were made before a session was given an effort are still read, and an effort that is none is not', async () => {
  const { RunRecordSchema, ManifestSchema } = await import('../src/store.ts')
  const record = { round: 'pilot-1', task: 'smoke', arm: 'baseline', n: 1, outcome: 'completed', attempts: 1, modelRequested: 'claude-fable-5-2', modelsReported: [], modelsThatWorked: [], sdkVersion: '0', claudeCodeVersion: '0', date: '2026-12-01', turns: 1, durationMs: 1, costUsd: 0, apiRetries: 0, rateLimitWaits: 0, mcpCalls: 0, skillCalls: 0, deniedToolCalls: 0, reachesOutside: [], workspaceHash: 'x' }
  expect('effort' in RunRecordSchema.parse(record)).toBe(false)
  expect(RunRecordSchema.parse({ ...record, effort: 'medium' }).effort).toBe('medium')
  expect(() => RunRecordSchema.parse({ ...record, effort: 'mye' })).toThrow()

  const arm = { skills: [], mcpServers: [], tools: [], instructionsLoaded: false, models: [], costUsd: 0, workspaceHash: 'x' }
  const manifest = { round: 'pilot-1', date: '2026-12-01', model: 'claude-fable-5-2', limits: { maxTurns: 1, maxMinutes: 1 }, sdkVersion: '0', claudeCodeVersion: '0', commit: 'x', snapshotHash: 'x', agentFacingHash: 'x', arms: { baseline: { workspaceHash: 'x' }, 'agent-layer': { workspaceHash: 'x' } }, tasks: ['smoke'], runsPerCell: 1, preflight: { ok: true, problems: [], claudeCodeVersion: '0', arms: { baseline: arm, 'agent-layer': arm } }, resumed: [], cost: { preflightUsd: [], attemptsUsd: {}, totalUsd: 0 } }
  expect('effort' in ManifestSchema.parse(manifest)).toBe(false)
  expect(ManifestSchema.parse({ ...manifest, effort: 'medium', superseded: { date: '2026-12-01', reason: 'x' } })).toMatchObject({ effort: 'medium' })
})
