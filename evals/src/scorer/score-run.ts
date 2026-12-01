import { mkdir, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import type { Snapshot } from '../snapshot.ts'
import type { Task } from '../tasks.ts'
import { createWorkspace } from '../workspace.ts'
import { a11y } from './checks/a11y.ts'
import { acceptance } from './checks/acceptance.ts'
import { build } from './checks/build.ts'
import { guardrails } from './checks/guardrails.ts'
import { typecheck } from './checks/typecheck.ts'
import { countElements } from './report.ts'
import { serve } from './serve.ts'
import { CHECK_IDS, NOT_RUN } from './types.ts'
import type { CheckResult, RunScore } from './types.ts'
import { exists, pageOf } from './workspace-files.ts'
import type { ScoringWorkspace } from './workspace-files.ts'

// One stored run in, its score out. The run's files are put into a workspace of their own, made
// from the snapshot the run was made with, and everything is found out again there: nothing the
// runner said about the run is read, and neither is the arm.

export interface ScoreRunOptions {
  /** The run's files: a directory with `pages/<task>.vue`, and `components/<task>/` if the run wrote any. */
  files: string
  task: Task
  snapshot: Snapshot
  /** A directory for this run alone. The workspace is made in it, as `workspace`, and is left there. */
  workDir: string
  /** Where to write a picture of the page: the first scenario, in the light theme. None is written when the build fails. */
  screenshot?: string
}

/** The name of the workspace, in `workDir`. */
const WORKSPACE = 'workspace'

/** What a run that did not write its page fails with. */
const NOT_WRITTEN = 'The page was not written.'

/** The checks that need the built application, run against it while it is served. */
async function inBrowser(workspace: ScoringWorkspace, task: Task, screenshot: string | undefined) {
  const server = await serve(workspace.dir)
  try {
    const browser = await chromium.launch()
    try {
      const { origin } = server
      const accessible = await a11y({ browser, origin, task, ...(screenshot === undefined ? {} : { screenshot }) })
      return { a11y: accessible.result, consoleProblems: accessible.consoleProblems, acceptance: await acceptance({ browser, origin, task }) }
    } finally {
      await browser.close()
    }
  } finally {
    await server.stop()
  }
}

/** A text with the place the workspace is in taken out of it: it names a file of the run, not a directory of this machine. */
function withoutPlaces(text: string, places: string[]): string {
  return places.reduce((cleaned, place) => cleaned.replaceAll(`${place}/`, '').replaceAll(place, '.'), text)
}

/** A result with the place the workspace is in taken out of what it says. */
function withoutPlace(result: CheckResult, places: string[]): CheckResult {
  return { status: result.status, findings: result.findings.map(({ where, what }) => ({ where: withoutPlaces(where, places), what: withoutPlaces(what, places) })) }
}

/** What the screen wrote to the console, as it is reported: how many messages, and each different one once, in order. */
function consoleReport(written: string[], places: string[]): RunScore['report']['consoleProblems'] {
  const messages = written.map((message) => withoutPlaces(message, places))
  return { count: messages.length, messages: [...new Set(messages)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)) }
}

/**
 * Scores one run with the five checks. The same files give the same score, whenever and wherever
 * they are scored: nothing in it is a time, a duration or a path of this machine.
 *
 * A run that did not write its page fails `typecheck` and `build`. When there is no build there is
 * nothing to serve, so `a11y` and `acceptance` are not run, and the guardrails are not run when
 * the run wrote no file for them to read.
 *
 * What the screen wrote to the console is in the report, and decides nothing: a check says what
 * its name says, and no check is named for the console.
 */
export async function scoreRun(options: ScoreRunOptions): Promise<RunScore> {
  const { task } = options
  await mkdir(options.workDir, { recursive: true })
  const { dir } = await createWorkspace({ dir: join(options.workDir, WORKSPACE), snapshot: options.snapshot, arm: 'scoring', task: task.id, files: options.files })
  const workspace: ScoringWorkspace = { dir, task: task.id }
  const notRun: RunScore['acceptance'] = task.acceptance.map(({ id }) => ({ id, status: 'not_run' }))

  // The guardrails read the run's files as they were written, so they are run whatever comes of the rest.
  const guarded = await guardrails(workspace)
  let checks: RunScore['checks']
  let checked = notRun
  let written: string[] = []

  if (!(await exists(join(dir, pageOf(task.id))))) {
    const missing: CheckResult = { status: 'fail', findings: [{ where: pageOf(task.id), what: NOT_WRITTEN }] }
    checks = { typecheck: missing, build: missing, guardrails: guarded.result, a11y: NOT_RUN, acceptance: NOT_RUN }
  } else {
    // One after the other: the type check and the build both write the types of the application.
    const typed = await typecheck(workspace)
    const built = await build(workspace)
    const shown = built.status === 'pass' ? await inBrowser(workspace, task, options.screenshot) : undefined
    checked = shown?.acceptance.checks ?? notRun
    written = shown?.consoleProblems ?? []
    checks = { typecheck: typed, build: built, guardrails: guarded.result, a11y: shown?.a11y ?? NOT_RUN, acceptance: shown?.acceptance.result ?? NOT_RUN }
  }

  // The directory under both of its names: the one it was given, and the one the system resolves it to.
  const places = [...new Set([await realpath(dir), dir])]
  const { vardeComponents, rawElements } = await countElements(workspace)
  return {
    task: task.id,
    checks: Object.fromEntries(CHECK_IDS.map((id) => [id, withoutPlace(checks[id], places)])) as RunScore['checks'],
    passedAll: CHECK_IDS.every((id) => checks[id].status === 'pass'),
    acceptance: checked,
    report: { vardeComponents, rawElements, guardrailFindingsByRule: guarded.findingsByRule, consoleProblems: consoleReport(written, places) },
  }
}
