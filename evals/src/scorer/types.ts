// What scoring one run gives. The same five checks for every run, whichever arm it is from.

export type CheckId = 'typecheck' | 'build' | 'guardrails' | 'a11y' | 'acceptance'

/** `not_run` is a check that could not be made: there was no page to look at, or no build to serve. */
export type CheckStatus = 'pass' | 'fail' | 'not_run'

export interface CheckResult {
  status: CheckStatus
  /** What was found wrong: where, as a path or a name from the run and never a place on this machine, and what. */
  findings: { where: string; what: string }[]
}

export interface RunScore {
  task: string
  checks: Record<CheckId, CheckResult>
  /** Whether all five checks passed. A check that was not run has not passed. */
  passedAll: boolean
  /** Every acceptance check of the task, in the order the task has them. */
  acceptance: { id: string; status: CheckStatus }[]
  /** What is reported beside the checks, and decides nothing. */
  report: {
    /** The elements in the run's templates that are components of Varde. */
    vardeComponents: number
    /** The elements in the run's templates that a component of Varde replaces. */
    rawElements: number
    guardrailFindingsByRule: Record<string, number>
    /**
     * The errors and warnings the screen wrote to the console when each scenario was loaded, in
     * the light theme and the dark: how many there were, and each different message once, in
     * order, with no path of the machine it was scored on.
     */
    consoleProblems: { count: number; messages: string[] }
  }
}

export const CHECK_IDS: CheckId[] = ['typecheck', 'build', 'guardrails', 'a11y', 'acceptance']

export const PASS: CheckResult = { status: 'pass', findings: [] }
export const NOT_RUN: CheckResult = { status: 'not_run', findings: [] }

/** A pass when nothing was found, and a fail with what was found. */
export function resultOf(findings: CheckResult['findings']): CheckResult {
  return { status: findings.length === 0 ? 'pass' : 'fail', findings }
}
