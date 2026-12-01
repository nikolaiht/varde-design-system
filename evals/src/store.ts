import { join } from 'node:path'
import * as z from 'zod'
import type { ArmId } from './arms.ts'
import type { RunScore } from './scorer/types.ts'

// What is stored of a round, as it is written and read: what the runner writes of the round and
// of each run, and the score the scorer writes of a run. A stored file is read through its
// schema, so a file that is not what was written is an error where it is read, and not a wrong
// number further on.
//
//   <round>/manifest.json                what the round was run with, and what every attempt of it cost
//   <round>/snapshot/                    the snapshot every workspace of the round was made from
//   <round>/<task>/<arm>/<n>/run.json    how the run went
//   <round>/<task>/<arm>/<n>/events.jsonl  every message of the run, scrubbed
//   <round>/<task>/<arm>/<n>/files/      the page and the components the run wrote
//   <round>/<task>/<arm>/<n>/score.json, screenshot.png   added by the scorer
//   <round>/scores.json                  the round as numbers, added by the scorer from every `score.json`

/** How a run ended. Only a `completed` and a `capped` run have files that say anything of the agent. */
export type Outcome = 'completed' | 'capped' | 'refused' | 'infra_error'

/** How hard a model is asked to think: the levels the `effort` option of the SDK takes. */
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export interface RunRecord {
  round: string
  task: string
  arm: ArmId
  /** Which run of its task and arm it is, from 1. */
  n: number
  outcome: Outcome
  /** How many times it was run, over every time the round was started: more than once when the harness failed. What is stored is the last. */
  attempts: number
  modelRequested: string
  /** The effort the session was started with. Not there in a run that was made before a session was given one. */
  effort?: Effort
  /** Every model an answer of the run came from, in order, each once. */
  modelsReported: string[]
  /** Every model that did work in the run, in order, each once: an answer of it used a tool. */
  modelsThatWorked: string[]
  sdkVersion: string
  claudeCodeVersion: string
  /** ISO date, no time. */
  date: string
  turns: number
  durationMs: number
  /**
   * What the session said it cost, in USD, in its last message: an estimate Claude Code makes from
   * the tokens it counted, and no invoice. 0 when the session ended without that message, as one
   * that ran out of time does, whatever it spent. Of the attempt that is stored: what the earlier
   * attempts of the run cost is in the manifest.
   */
  costUsd: number
  /** How many times a request to the API failed and was made again after a wait, as Claude Code reported it. */
  apiRetries: number
  /** How many of those were because the rate limit was reached. */
  rateLimitWaits: number
  mcpCalls: number
  skillCalls: number
  deniedToolCalls: number
  /**
   * What the files the run wrote name outside its workspace, each as `<file>: <what it names>`:
   * an import, an `@import`, a `url()` or a pattern of files that a build would read from
   * somewhere else on the machine. A run that has any is one whose files a person reads before
   * they are committed. It changes nothing of how the run is counted.
   */
  reachesOutside: string[]
  /** The hash of the workspace the run started in. */
  workspaceHash: string
}

/**
 * Whether a model an answer came from is the model that was asked for: it has its name, or its
 * name followed by a hyphen and a date of eight digits, which is how the API names one version
 * of a model.
 */
export function modelMatches(requested: string, reported: string): boolean {
  return reported === requested || (reported.startsWith(`${requested}-`) && /^\d{8}$/.test(reported.slice(requested.length + 1)))
}

/** Whether an answer of a run came from another model than the one that was asked for. */
export function anotherModelAnswered(run: { modelRequested: string; modelsReported: readonly string[] }): boolean {
  return run.modelsReported.some((model) => !modelMatches(run.modelRequested, model))
}

/** Whether another model than the one that was asked for did work in a run: an answer of it used a tool. Such a run is not a run of the eval, however it ended. */
export function anotherModelWorked(run: { modelRequested: string; modelsThatWorked: readonly string[] }): boolean {
  return run.modelsThatWorked.some((model) => !modelMatches(run.modelRequested, model))
}

export interface Limits {
  maxTurns: number
  maxMinutes: number
  maxCostUsd?: number
}

/** What a session of one arm reported when it was started, before a round. */
export interface ArmPreflight {
  skills: string[]
  mcpServers: { name: string; status: string }[]
  tools: string[]
  /** Whether the session said its instructions hold the section of Varde. `null` when it said neither yes nor no. */
  instructionsLoaded: boolean | null
  /** Every model an answer of the session came from. */
  models: string[]
  /** What the session said it cost, in USD: see `costUsd` of a run. */
  costUsd: number
  /** The hash of the workspace of the arm with the data of no task. */
  workspaceHash: string
}

export interface PreflightResult {
  /** Whether a round may start: each arm has what it is to have, and nothing of the other. */
  ok: boolean
  /** What was wrong, one sentence for each thing. */
  problems: string[]
  claudeCodeVersion: string
  arms: Record<ArmId, ArmPreflight>
}

export interface Manifest {
  round: string
  /** ISO date, no time. */
  date: string
  model: string
  /** The effort every session of the round was started with. Not there in a round that was run before a session was given one. */
  effort?: Effort
  limits: Limits
  sdkVersion: string
  claudeCodeVersion: string
  /** The commit of the repository the round was run from. */
  commit: string
  snapshotHash: string
  /** The hash of what an agent sees, of the frozen files, as it was when the round was run: the entry of `evals/freeze.json` the round is of. */
  agentFacingHash: string
  arms: Record<ArmId, { workspaceHash: string }>
  tasks: string[]
  runsPerCell: number
  /** What the round may cost in all, in USD, when it has a budget: no run is started once `cost.totalUsd` has reached it. */
  maxRoundUsd?: number
  /** What the arms reported the last time the round was started. */
  preflight: PreflightResult
  /** Every time the round was continued after it had stopped: when, and from which commit. */
  resumed: { date: string; commit: string }[]
  cost: RoundCost
  /**
   * That the round was set aside, when and why: something an agent saw in it was wrong, and it
   * was run again as another round. A superseded round is kept as it is stored. It is a round of
   * the entry of the freeze it was run under, is not held to the files or the model there are
   * now, is not scored again by a check, and is not continued.
   */
  superseded?: { date: string; reason: string }
}

/**
 * What a round cost, in USD, as the sessions themselves reported it: see `costUsd` of a run for
 * what that figure is and is not. Every session is here, also the ones nothing is stored of: an
 * attempt that was made again, and the sessions of each preflight.
 */
export interface RoundCost {
  /** Each session of each preflight of the round, in the order they were run. */
  preflightUsd: number[]
  /** Each attempt of each run, by the name of the run, `<task>/<arm>/<n>`, in the order they were made. */
  attemptsUsd: Record<string, number[]>
  /** The sum of them all. */
  totalUsd: number
}

const ArmIdSchema = z.enum(['baseline', 'agent-layer'])
const EffortSchema = z.enum(['low', 'medium', 'high', 'xhigh', 'max'])
const count = z.number().int().nonnegative()
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/** The keys are in the order they are written in. */
export const RunRecordSchema: z.ZodType<RunRecord> = z.strictObject({
  round: z.string(),
  task: z.string(),
  arm: ArmIdSchema,
  n: z.number().int().positive(),
  outcome: z.enum(['completed', 'capped', 'refused', 'infra_error']),
  attempts: z.number().int().positive(),
  modelRequested: z.string(),
  effort: EffortSchema.optional(),
  modelsReported: z.array(z.string()),
  modelsThatWorked: z.array(z.string()),
  sdkVersion: z.string(),
  claudeCodeVersion: z.string(),
  date: day,
  turns: count,
  durationMs: count,
  costUsd: z.number().nonnegative(),
  apiRetries: count,
  rateLimitWaits: count,
  mcpCalls: count,
  skillCalls: count,
  deniedToolCalls: count,
  reachesOutside: z.array(z.string()),
  workspaceHash: z.string(),
})

const LimitsSchema: z.ZodType<Limits> = z.strictObject({
  maxTurns: z.number().int().positive(),
  maxMinutes: z.number().positive(),
  maxCostUsd: z.number().positive().optional(),
})

const ArmPreflightSchema: z.ZodType<ArmPreflight> = z.strictObject({
  skills: z.array(z.string()),
  mcpServers: z.array(z.strictObject({ name: z.string(), status: z.string() })),
  tools: z.array(z.string()),
  instructionsLoaded: z.boolean().nullable(),
  models: z.array(z.string()),
  costUsd: z.number().nonnegative(),
  workspaceHash: z.string(),
})

const PreflightResultSchema: z.ZodType<PreflightResult> = z.strictObject({
  ok: z.boolean(),
  problems: z.array(z.string()),
  claudeCodeVersion: z.string(),
  arms: z.strictObject({ baseline: ArmPreflightSchema, 'agent-layer': ArmPreflightSchema }),
})

const ArmHashSchema = z.strictObject({ workspaceHash: z.string() })

/** The keys are in the order they are written in. */
export const ManifestSchema: z.ZodType<Manifest> = z.strictObject({
  round: z.string(),
  date: day,
  model: z.string(),
  effort: EffortSchema.optional(),
  limits: LimitsSchema,
  sdkVersion: z.string(),
  claudeCodeVersion: z.string(),
  commit: z.string(),
  snapshotHash: z.string(),
  agentFacingHash: z.string(),
  arms: z.strictObject({ baseline: ArmHashSchema, 'agent-layer': ArmHashSchema }),
  tasks: z.array(z.string()),
  runsPerCell: z.number().int().positive(),
  maxRoundUsd: z.number().positive().optional(),
  preflight: PreflightResultSchema,
  resumed: z.array(z.strictObject({ date: day, commit: z.string() })),
  cost: z.strictObject({
    preflightUsd: z.array(z.number().nonnegative()),
    attemptsUsd: z.record(z.string(), z.array(z.number().nonnegative())),
    totalUsd: z.number().nonnegative(),
  }),
  superseded: z.strictObject({ date: day, reason: z.string().min(1) }).optional(),
})

/** The name of each file of a round, in the directory of the round or of a run. */
export const STORED = {
  manifest: 'manifest.json',
  snapshot: 'snapshot',
  run: 'run.json',
  events: 'events.jsonl',
  files: 'files',
  score: 'score.json',
  screenshot: 'screenshot.png',
  scores: 'scores.json',
} as const

/** The name a pilot gets when it is given none, among the rounds that are stored: `pilot-<n>`, with the number after the highest that is taken. */
export function nextPilotName(stored: readonly string[]): string {
  const taken = stored.flatMap((name) => /^pilot-(\d+)$/.exec(name)?.[1] ?? []).map(Number)
  return `pilot-${Math.max(0, ...taken) + 1}`
}

/** Where a run is stored, in the directory of its round. */
export function runDir(round: string, task: string, arm: ArmId, n: number): string {
  return join(round, task, arm, String(n))
}

const stored = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`

/** A record as it is stored: JSON with its keys in the order of the schema. */
export function serializeRunRecord(record: RunRecord): string {
  return stored(RunRecordSchema.parse(record))
}

/** The record a stored text holds. It is an error when the text is not a record. */
export function parseRunRecord(text: string): RunRecord {
  return RunRecordSchema.parse(JSON.parse(text))
}

/** A manifest as it is stored: JSON with its keys in the order of the schema. */
export function serializeManifest(manifest: Manifest): string {
  return stored(ManifestSchema.parse(manifest))
}

/** The manifest a stored text holds. It is an error when the text is not a manifest. */
export function parseManifest(text: string): Manifest {
  return ManifestSchema.parse(JSON.parse(text))
}

/** Events as they are stored: one line of JSON for each. */
export function serializeEvents(events: readonly unknown[]): string {
  return events.map((event) => `${JSON.stringify(event)}\n`).join('')
}

const CheckStatusSchema = z.enum(['pass', 'fail', 'not_run'])

const CheckResultSchema = z.strictObject({
  status: CheckStatusSchema,
  findings: z.array(z.strictObject({ where: z.string(), what: z.string() })),
})

/** The keys are in the order they are written in. */
export const RunScoreSchema: z.ZodType<RunScore> = z.strictObject({
  task: z.string(),
  checks: z.strictObject({
    typecheck: CheckResultSchema,
    build: CheckResultSchema,
    guardrails: CheckResultSchema,
    a11y: CheckResultSchema,
    acceptance: CheckResultSchema,
  }),
  passedAll: z.boolean(),
  acceptance: z.array(z.strictObject({ id: z.string(), status: CheckStatusSchema })),
  report: z.strictObject({
    vardeComponents: z.number().int().nonnegative(),
    rawElements: z.number().int().nonnegative(),
    guardrailFindingsByRule: z.record(z.string(), z.number().int().positive()),
    consoleProblems: z.strictObject({ count: z.number().int().nonnegative(), messages: z.array(z.string()) }),
  }),
})

/**
 * A score as it is stored: JSON with its keys in the order of the schema and the guardrails in
 * the order of their names, indented by two spaces, with a line break at the end. The same score
 * is the same bytes.
 */
export function serializeRunScore(score: RunScore): string {
  const parsed = RunScoreSchema.parse(score)
  const byRule = Object.entries(parsed.report.guardrailFindingsByRule).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return `${JSON.stringify({ ...parsed, report: { ...parsed.report, guardrailFindingsByRule: Object.fromEntries(byRule) } }, null, 2)}\n`
}

/** The score a stored text holds. It is an error when the text is not a score. */
export function parseRunScore(text: string): RunScore {
  return RunScoreSchema.parse(JSON.parse(text))
}
