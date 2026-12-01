import { TASKS } from '../../tasks/index.ts'
import { ARMS } from '../arms.ts'
import type { ArmId } from '../arms.ts'
import { anotherModelAnswered, parseRunScore, serializeRunScore } from '../store.ts'
import type { Outcome, RunRecord } from '../store.ts'
import type { Task } from '../tasks.ts'
import { CHECK_IDS, NOT_RUN } from './types.ts'
import type { CheckId, RunScore } from './types.ts'
import { wilson } from './wilson.ts'

// A round as numbers: the share of the runs of each arm that passed every check, and each check,
// of all the tasks and of each split. It is made from the record and the score of every run and
// from nothing else, and holds nothing of when, where or how fast: the same runs are the same
// bytes, in whatever order they are given.

/** A share of runs, with its 95 % Wilson interval. With no run counted the share is 0 and the interval the whole of 0 to 1. */
export interface Share {
  passed: number
  total: number
  share: number
  low: number
  high: number
}

/** The shares of a set of runs: the runs that passed every check, and the runs that passed each. */
export interface Rates {
  passedAll: Share
  checks: Record<CheckId, Share>
}

export interface Scores {
  round: string
  /**
   * The hash of what scores, of the frozen files, as it was when these numbers were made: the
   * checks and the scorer they are the numbers of. When what scores is changed, the round is
   * scored again, and this says that it was.
   */
  scoringHash: string
  /** The runs the harness failed. They are in no share. */
  excluded: { task: string; arm: ArmId; n: number; outcome: 'infra_error' }[]
  /**
   * The runs an answer of which came from another model than the one asked for, with how each
   * ended. One that another model did work in, by using a tool, is an `infra_error` and is in no
   * share, also when it ended in a refusal. One that ended in a refusal another model wrote,
   * with no work by it, is `refused`, and is counted as a run that passed nothing. None is
   * `completed` or `capped`, and none with work by another model is counted: a check of the
   * round fails if one is.
   */
  modelMismatches: { task: string; arm: ArmId; n: number; outcome: Outcome; modelRequested: string; modelsReported: string[] }[]
  /**
   * The runs whose files name something outside their workspace, with what each names: an import,
   * an `@import`, a `url()` or a pattern of files that a build would read from somewhere else on
   * the machine. Such a run is counted as its outcome says. It is listed so that a person reads
   * its files before they are committed, and knows which scores rest on a run that reached out.
   */
  reachesOutside: { task: string; arm: ArmId; n: number; outcome: Outcome; found: string[] }[]
  arms: Record<ArmId, { all: Rates; dev: Rates; heldOut: Rates }>
  /** Whether the intervals of the two arms share a point, for the share of runs that passed every check. */
  intervalsOverlap: { all: boolean; dev: boolean; heldOut: boolean }
  /**
   * Reported, and part of no share: how many runs of each arm wrote an error or a warning to the
   * console when their screen was loaded. It is what was found the time the round was scored:
   * another scoring of the same files may find another count, so a check of a stored round
   * leaves this out, and what each run reports of the console with it.
   */
  runsWithConsoleProblems: Record<ArmId, number>
  /** Every run that is counted, by task, then arm, then number. */
  runs: (RunScore & { arm: ArmId; n: number; outcome: Outcome })[]
}

type Counted = Scores['runs'][number]

/** The sets of runs an arm has shares of, and the split of the tasks in each. Every task is in `all`, the one the harness is tried on among them. */
const SETS = { all: undefined, dev: 'dev', heldOut: 'held-out' } as const satisfies Record<string, Task['split'] | undefined>

type SetId = keyof typeof SETS

const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** By task, then arm, then number. */
const byRun = (a: { task: string; arm: ArmId; n: number }, b: { task: string; arm: ArmId; n: number }): number => inOrder(a.task, b.task) || inOrder(a.arm, b.arm) || a.n - b.n

const nameOf = (run: { task: string; arm: ArmId; n: number }): string => `${run.task}/${run.arm}/${run.n}`

/** Whether two intervals share a point. Two that touch do. */
export function overlap(a: { low: number; high: number }, b: { low: number; high: number }): boolean {
  return a.low <= b.high && b.low <= a.high
}

function shareOf(passed: number, total: number): Share {
  return { passed, total, share: total === 0 ? 0 : passed / total, ...wilson(passed, total) }
}

function ratesOf(runs: readonly Counted[]): Rates {
  const checks = Object.fromEntries(CHECK_IDS.map((id) => [id, shareOf(runs.filter((run) => run.checks[id].status === 'pass').length, runs.length)])) as Record<CheckId, Share>
  return { passedAll: shareOf(runs.filter((run) => run.passedAll).length, runs.length), checks }
}

/** What is counted of a run the model refused: no check was passed, whatever its files hold. */
function nothingOf(task: string): RunScore {
  return {
    task,
    checks: { typecheck: NOT_RUN, build: NOT_RUN, guardrails: NOT_RUN, a11y: NOT_RUN, acceptance: NOT_RUN },
    passedAll: false,
    acceptance: [],
    report: { vardeComponents: 0, rawElements: 0, guardrailFindingsByRule: {}, consoleProblems: { count: 0, messages: [] } },
  }
}

/**
 * The scores of a round, from the record of every run and the score of every run that has one,
 * with the hash of what scored them.
 *
 * A `completed` and a `capped` run are counted as their score says. A `refused` run is counted as
 * one that passed nothing. An `infra_error` run is listed in `excluded` and counted nowhere. It is
 * an error when a run that is to be counted has no score, when a run is given twice, and when a
 * run is of a task that is none.
 */
export function aggregate(round: string, runs: { record: RunRecord; score?: RunScore }[], scoringHash: string): Scores {
  const splits = new Map(TASKS.map((task) => [task.id, task.split]))
  const seen = new Set<string>()
  const counted: Counted[] = []
  const excluded: Scores['excluded'] = []
  const modelMismatches: Scores['modelMismatches'] = []
  const reachesOutside: Scores['reachesOutside'] = []

  for (const { record, score } of runs) {
    const { task, arm, n, outcome } = record
    const name = nameOf(record)
    if (!splits.has(task)) throw new Error(`"${task}" is not a task, so the run ${name} cannot be counted.`)
    if (seen.has(name)) throw new Error(`The run ${name} is there twice.`)
    seen.add(name)

    if (anotherModelAnswered(record)) modelMismatches.push({ task, arm, n, outcome, modelRequested: record.modelRequested, modelsReported: [...record.modelsReported] })

    if (record.reachesOutside.length > 0) reachesOutside.push({ task, arm, n, outcome, found: [...record.reachesOutside] })

    if (outcome === 'infra_error') excluded.push({ task, arm, n, outcome })
    else if (outcome === 'refused') counted.push({ ...nothingOf(task), arm, n, outcome })
    else if (score === undefined) throw new Error(`The run ${name} has not been scored.`)
    // Through the stored form, so that the keys of a score are in the order they are stored in.
    else counted.push({ ...parseRunScore(serializeRunScore(score)), arm, n, outcome })
  }
  counted.sort(byRun)

  const arms = Object.values(ARMS).map((arm) => arm.id)
  const of = (arm: ArmId, set: SetId): Counted[] => counted.filter((run) => run.arm === arm && (SETS[set] === undefined || splits.get(run.task) === SETS[set]))
  const rates = Object.fromEntries(arms.map((arm) => [arm, { all: ratesOf(of(arm, 'all')), dev: ratesOf(of(arm, 'dev')), heldOut: ratesOf(of(arm, 'heldOut')) }])) as Scores['arms']
  const overlaps = (set: SetId): boolean => overlap(rates.baseline[set].passedAll, rates['agent-layer'][set].passedAll)

  return {
    round,
    scoringHash,
    excluded: excluded.sort(byRun),
    modelMismatches: modelMismatches.sort(byRun),
    reachesOutside: reachesOutside.sort(byRun),
    arms: rates,
    intervalsOverlap: { all: overlaps('all'), dev: overlaps('dev'), heldOut: overlaps('heldOut') },
    runsWithConsoleProblems: Object.fromEntries(arms.map((arm) => [arm, of(arm, 'all').filter((run) => run.report.consoleProblems.count > 0).length])) as Record<ArmId, number>,
    runs: counted,
  }
}

/** The scores of a round as they are stored, in `scores.json`: indented by two spaces, with a line break at the end. */
export function serializeScores(scores: Scores): string {
  return `${JSON.stringify(scores, null, 2)}\n`
}
