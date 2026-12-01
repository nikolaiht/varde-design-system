import { cp, lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ARMS } from '../arms.ts'
import type { Arm, ArmId } from '../arms.ts'
import { componentsOf, pageOf } from '../scorer/workspace-files.ts'
import type { Snapshot } from '../snapshot.ts'
import { parseManifest, parseRunRecord, runDir, serializeEvents, serializeManifest, serializeRunRecord, STORED } from '../store.ts'
import type { Effort, Limits, Manifest, PreflightResult, RunRecord } from '../store.ts'
import { loadTask } from '../tasks.ts'
import type { Task } from '../tasks.ts'
import { createRunEnv, runDirectory } from './env.ts'
import { HARNESS, keyOf } from './harness.ts'
import type { Harness } from './harness.ts'
import { preflight } from './preflight.ts'
import { runOnce, sdkVersion, today } from './run-once.ts'
import type { Query, Ran } from './run-once.ts'
import { scrub } from './scrub.ts'

// A round: every task, in both arms, a number of times, with one model and one set of limits.
// It makes the snapshot the round is run with, checks both arms, and then runs every run in a
// workspace of its own, outside the repository, and stores what the run wrote, how it went and
// what was said. It scores nothing: the scorer reads what is stored here.
//
// A round is paid for run by run, so nothing that goes wrong in one run ends it: whatever a run
// throws is stored as a run the harness failed, and the round goes on. What every session cost is
// written to the manifest as it ends. A round that stopped, because the machine did or because
// its budget was reached, is continued with `resumeRound`, which runs the runs that have no run
// stored that can be counted.

interface Shared {
  query: Query
  /** How many runs are under way at one time. */
  concurrency: number
  /** What the round may cost in all, in USD. No run is started once what it has cost has reached this. */
  maxRoundUsd?: number
  /** What the round is given in place of the snapshot, the workspaces and the repository of this machine. */
  harness?: Partial<Harness>
  /** Where it is said what went wrong beside the runs: a directory that could not be removed, a run that could not be stored. stderr, unless it is given. */
  log?: (line: string) => void
}

export interface RunRoundOptions extends Shared {
  /** The name of the round. */
  round: string
  /** The ids of the tasks, in the order the manifest lists them. */
  tasks: string[]
  /** How many times each task is run in each arm. */
  runsPerCell: number
  model: string
  /** How hard the model is asked to think, in every session of the round. */
  effort?: Effort
  limits: Limits
  /** The directory the round is stored in. It is made, and must not exist. */
  out: string
}

export interface ResumeRoundOptions extends Shared {
  /** The directory the round is stored in. */
  out: string
  /** The model the eval is of. A round of another model is not continued. */
  model: string
  /** The effort the eval is of. A round of another effort is not continued. */
  effort?: Effort
}

export interface RanRound {
  manifest: Manifest
  /** The runs that have no run stored that can be counted, each as `<task>/<arm>/<n>`: not run yet, or failed by the harness every time. */
  pending: string[]
  /** Why the round stopped before every run had been made, when it did: what it had cost reached its budget. */
  stopped?: 'budget'
}

/** How many times a run is made when the harness fails, each time the round is started: once, and twice more. */
const ATTEMPTS = 3

const TASKS = fileURLToPath(new URL('../../tasks', import.meta.url))

interface Cell {
  task: Task
  brief: string
  arm: Arm
  n: number
}

const nameOf = (cell: Cell): string => `${cell.task.id}/${cell.arm.id}/${cell.n}`

async function exists(path: string): Promise<boolean> {
  return lstat(path).then(
    () => true,
    () => false,
  )
}

const said = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * The manifest of a round as it is stored, and what the round has cost. Every session that ends
 * is added here and the file written again, one write at a time and whole, so the file says what
 * was spent also when the round does not get to its end.
 */
interface Ledger {
  /** The manifest as it is now. */
  readonly manifest: Manifest
  /** What the round has cost so far. */
  readonly totalUsd: number
  /** How many times a run has been made, over every time the round was started. */
  attemptsOf(run: string): number
  /** Changes the manifest, and writes it. */
  change(change: (manifest: Manifest) => Manifest): Promise<void>
  /** Adds what an attempt of a run cost, and writes the manifest. */
  addAttempt(run: string, costUsd: number): Promise<void>
}

function ledgerOf(file: string, first: Manifest): Ledger {
  let manifest = first
  let writing: Promise<void> = Promise.resolve()

  const change = (how: (manifest: Manifest) => Manifest): Promise<void> => {
    // After the write before it, whether that one could be made or not: one write that fails is not every write after it.
    const written = writing
      .catch(() => undefined)
      .then(async () => {
        const changed = how(manifest)
        const { preflightUsd, attemptsUsd } = changed.cost
        const sum = [...preflightUsd, ...Object.values(attemptsUsd).flat()].reduce((total, cost) => total + cost, 0)
        // To a millionth of a dollar: a sum of fractions is not left to say 0.30000000000000004.
        // What is known is kept before it is written, so the budget is held to it also when the file cannot be written.
        manifest = { ...changed, cost: { preflightUsd, attemptsUsd, totalUsd: Math.round(sum * 1e6) / 1e6 } }
        await writeFile(`${file}.writing`, serializeManifest(manifest))
        await rename(`${file}.writing`, file)
      })
    writing = written
    return written
  }

  return {
    get manifest() {
      return manifest
    },
    get totalUsd() {
      return manifest.cost.totalUsd
    },
    attemptsOf: (run) => manifest.cost.attemptsUsd[run]?.length ?? 0,
    change,
    addAttempt: (run, costUsd) => change((now) => ({ ...now, cost: { ...now.cost, attemptsUsd: { ...now.cost.attemptsUsd, [run]: [...(now.cost.attemptsUsd[run] ?? []), costUsd] } } })),
  }
}

interface Context {
  query: Query
  round: string
  model: string
  effort: Effort | undefined
  limits: Limits
  out: string
  harness: Harness
  snapshot: Snapshot
  key: string
  corepackHome: string
  ledger: Ledger
  /** What the round may cost in all, in USD, when it has a budget. */
  maxRoundUsd: number | undefined
  log: (line: string) => void
}

/** Whether the round has cost what it may: no run, and no attempt of one, is started then. */
const overBudget = (context: Context): boolean => context.maxRoundUsd !== undefined && context.ledger.totalUsd >= context.maxRoundUsd

/** Copies a file or a directory of a workspace to the same path under `to`, when the workspace has it. */
async function copyOut(workspace: string, path: string, to: string): Promise<void> {
  if (!(await exists(join(workspace, path)))) return
  await mkdir(dirname(join(to, path)), { recursive: true })
  // A link is not copied, and neither is what it points to: nothing from outside the workspace is stored.
  await cp(join(workspace, path), join(to, path), { recursive: true, filter: async (source) => !(await lstat(source)).isSymbolicLink() })
}

/** A run that the harness could not make: why, as the one event of it. */
async function failed(cell: Cell, context: Pick<Context, 'model' | 'effort'>, subtype: string, error: unknown, workspace: string, key: string): Promise<Ran> {
  const { model, effort } = context
  return {
    record: {
      task: cell.task.id,
      arm: cell.arm.id,
      outcome: 'infra_error',
      modelRequested: model,
      ...(effort === undefined ? {} : { effort }),
      modelsReported: [],
      modelsThatWorked: [],
      sdkVersion: await sdkVersion(),
      claudeCodeVersion: '',
      date: today(),
      turns: 0,
      durationMs: 0,
      costUsd: 0,
      apiRetries: 0,
      rateLimitWaits: 0,
      mcpCalls: 0,
      skillCalls: 0,
      deniedToolCalls: 0,
      reachesOutside: [],
    },
    events: [scrub({ type: 'harness', subtype, message: said(error) }, { workspace, home: homedir(), key })],
  }
}

/**
 * Removes what an attempt was made in. A build the agent started may still be writing there when
 * the run is aborted, so it is tried more than once, and a directory that cannot be removed is
 * said and left: it is in the temporary directory, and no run fails for it.
 */
async function remove(dir: string, context: Context): Promise<void> {
  try {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  } catch (error) {
    context.log(String(scrub(`A directory a run was made in could not be removed: ${said(error)}`, { workspace: dir, home: homedir(), key: context.key })))
  }
}

/** Stores a run where its round has it: the record, the events, and the files when there are any to copy. What was stored of the run before is replaced. */
async function store(context: Context, cell: Cell, ran: Ran, workspaceHash: string, workspace?: string): Promise<void> {
  const stored = runDir(context.out, cell.task.id, cell.arm.id, cell.n)
  const files = join(stored, STORED.files)
  await rm(stored, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  await mkdir(files, { recursive: true })
  if (workspace !== undefined) {
    await copyOut(workspace, pageOf(cell.task.id), files)
    await copyOut(workspace, componentsOf(cell.task.id), files)
  }
  const record: RunRecord = { ...ran.record, round: context.round, n: cell.n, attempts: Math.max(1, context.ledger.attemptsOf(nameOf(cell))), workspaceHash }
  await writeFile(join(stored, STORED.events), serializeEvents(ran.events))
  // The record last: a run with a record is a run that was stored whole.
  await writeFile(join(stored, STORED.run), serializeRunRecord(record))
}

/**
 * Makes one run, again while the harness fails, each time in a new workspace with a new home,
 * and stores the last attempt: the files the run may have written, the record and the events.
 * What every attempt cost goes into the manifest. Everything an attempt was made in is removed.
 *
 * It does not throw. Whatever goes wrong in it is stored as a run the harness failed, and when
 * even that cannot be stored it is said, and the run is left as one that was not made.
 */
async function runCell(context: Context, cell: Cell): Promise<void> {
  const { harness, snapshot, key, ledger } = context
  try {
    for (let attempt = 1; ; attempt++) {
      const dir = await runDirectory('varde-evals-run-')
      try {
        let ran: Ran
        let workspaceHash = ''
        try {
          const workspace = await harness.createWorkspace({ dir: join(dir, 'workspace'), snapshot, arm: cell.arm.id, task: cell.task.id })
          workspaceHash = workspace.hash
          const env = await createRunEnv({ dir, key, corepackHome: context.corepackHome })
          ran = await runOnce({ query: context.query, workspace: workspace.dir, arm: cell.arm, task: cell.task, brief: cell.brief, model: context.model, ...(context.effort === undefined ? {} : { effort: context.effort }), limits: context.limits, env })
        } catch (error) {
          ran = await failed(cell, context, 'no_workspace', error, join(dir, 'workspace'), key)
        }
        // A manifest that cannot be written is said, and is no reason to lose the run that was just made.
        await ledger.addAttempt(nameOf(cell), ran.record.costUsd).catch((error: unknown) => context.log(String(scrub(`What ${nameOf(cell)} cost, ${ran.record.costUsd} USD, could not be written to the manifest: ${said(error)}`, { workspace: '', home: homedir(), key }))))
        // A run the harness failed is made again, while the round has not cost what it may: the budget is asked before every attempt.
        if (ran.record.outcome === 'infra_error' && attempt < ATTEMPTS && !overBudget(context)) continue

        await store(context, cell, ran, workspaceHash, join(dir, 'workspace'))
        return
      } finally {
        await remove(dir, context)
      }
    }
  } catch (error) {
    try {
      await store(context, cell, await failed(cell, context, 'run_threw', error, '', key), '')
    } catch (again) {
      context.log(String(scrub(`The run ${nameOf(cell)} could not be stored, and is left as one that was not made: ${said(again)}`, { workspace: '', home: homedir(), key })))
    }
  }
}

/** Whether a run is stored that can be counted: one with a record, which did not end in a failure of the harness. */
async function counted(out: string, cell: Cell): Promise<boolean> {
  try {
    return parseRunRecord(await readFile(join(runDir(out, cell.task.id, cell.arm.id, cell.n), STORED.run), 'utf8')).outcome !== 'infra_error'
  } catch {
    return false
  }
}

/** The runs of a round, in the order they are made in: by task as the manifest lists them, then arm, then number. */
async function cellsOf(tasks: readonly string[], runsPerCell: number): Promise<Cell[]> {
  const loaded: { task: Task; brief: string }[] = []
  for (const id of tasks) loaded.push({ task: await loadTask(id), brief: await readFile(join(TASKS, id, 'brief.md'), 'utf8') })
  return loaded.flatMap(({ task, brief }) => Object.values(ARMS).flatMap((arm) => Array.from({ length: runsPerCell }, (_, index) => ({ task, brief, arm, n: index + 1 }))))
}

/**
 * Makes every run that has none stored that can be counted, at most `concurrency` at one time,
 * and says which are left. Before each run is started, what the round has cost is held against
 * its budget, and once it has reached it no more are started: the ones under way are finished.
 */
async function runCells(context: Context, cells: readonly Cell[], concurrency: number): Promise<Pick<RanRound, 'pending' | 'stopped'>> {
  const jobs: Cell[] = []
  for (const cell of cells) if (!(await counted(context.out, cell))) jobs.push(cell)

  let next = 0
  let stopped = false
  const worker = async (): Promise<void> => {
    while (next < jobs.length) {
      if (overBudget(context)) {
        stopped = true
        return
      }
      await runCell(context, jobs[next++]!)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker))

  const pending: string[] = []
  for (const cell of cells) if (!(await counted(context.out, cell))) pending.push(nameOf(cell))
  return { pending, ...(stopped ? { stopped: 'budget' as const } : {}) }
}

/** What a failed preflight is told as: what was wrong, and what finding it out cost. */
function preflightFailure(round: string, checked: PreflightResult): Error {
  const cost = Object.values(checked.arms).reduce((total, arm) => total + arm.costUsd, 0)
  return new Error(`The preflight failed, so the round "${round}" was not run:\n${checked.problems.map((problem) => `- ${problem}`).join('\n')}\nThe sessions of the preflight said they cost ${cost} USD.`)
}

const preflightCosts = (checked: PreflightResult): number[] => Object.values(ARMS).map((arm) => checked.arms[arm.id].costUsd)

/**
 * Runs a round and stores it in `out`: `snapshot/`, `manifest.json`, and for every run
 * `<task>/<arm>/<n>/` with `files/`, `run.json` and `events.jsonl`.
 *
 * The preflight is run first. When it fails nothing is run, nothing is left in `out`, and the
 * error says what was wrong. A run that ends in `infra_error` is made again, up to twice, each
 * time in a new workspace. A run that was capped or refused is not. Nothing a run throws ends
 * the round. With `maxRoundUsd`, no run is started once the round has cost that much.
 */
export async function runRound(options: RunRoundOptions): Promise<RanRound> {
  const harness: Harness = { ...HARNESS, ...options.harness }
  const log = options.log ?? ((line: string) => console.error(line))
  const key = keyOf(process.env)
  if (!Number.isInteger(options.runsPerCell) || options.runsPerCell < 1) throw new Error(`A round has one run or more of each task in each arm, and not ${options.runsPerCell}.`)

  const cells = await cellsOf(options.tasks, options.runsPerCell)

  if (await exists(options.out)) throw new Error(`${options.out} exists already, so no round was stored there. A round is never run over another: one that stopped is continued with \`--resume\`.`)
  await mkdir(options.out, { recursive: true })

  let corepackHome: string | undefined
  try {
    let ledger: Ledger
    let snapshot: Snapshot
    try {
      snapshot = await harness.createSnapshot(join(options.out, STORED.snapshot))
      corepackHome = await harness.preparePnpm(snapshot)
      const checked = await preflight({ query: options.query, snapshot, model: options.model, ...(options.effort === undefined ? {} : { effort: options.effort }), corepackHome, harness })
      if (!checked.ok) throw preflightFailure(options.round, checked)

      const costs = preflightCosts(checked)
      const manifest: Manifest = {
        round: options.round,
        date: today(),
        model: options.model,
        ...(options.effort === undefined ? {} : { effort: options.effort }),
        limits: options.limits,
        sdkVersion: await sdkVersion(),
        claudeCodeVersion: checked.claudeCodeVersion,
        commit: await harness.commit(),
        snapshotHash: snapshot.hash,
        agentFacingHash: await harness.agentFacingHash(),
        arms: Object.fromEntries(Object.values(ARMS).map((arm) => [arm.id, { workspaceHash: checked.arms[arm.id].workspaceHash }])) as Record<ArmId, { workspaceHash: string }>,
        tasks: options.tasks,
        runsPerCell: options.runsPerCell,
        ...(options.maxRoundUsd === undefined ? {} : { maxRoundUsd: options.maxRoundUsd }),
        preflight: checked,
        resumed: [],
        cost: { preflightUsd: costs, attemptsUsd: {}, totalUsd: 0 },
      }
      ledger = ledgerOf(join(options.out, STORED.manifest), manifest)
      await ledger.change((unchanged) => unchanged)
    } catch (error) {
      // Nothing was run, so nothing of the round is kept, and its name is free.
      await rm(options.out, { recursive: true, force: true })
      throw error
    }

    const context: Context = { query: options.query, round: options.round, model: options.model, effort: options.effort, limits: options.limits, out: options.out, harness, snapshot, key, corepackHome, ledger, maxRoundUsd: options.maxRoundUsd, log }
    const ended = await runCells(context, cells, options.concurrency)
    return { manifest: ledger.manifest, ...ended }
  } finally {
    if (corepackHome !== undefined) await rm(corepackHome, { recursive: true, force: true })
  }
}

/**
 * Continues a round that is stored in `out`: runs every run of it that has no run stored that can
 * be counted, with what the round was started with, which is read from its manifest and its
 * snapshot. A run the harness failed every time is among them, and is made again.
 *
 * A round is continued only as the round it was started as: with the model, the effort and the
 * version of the SDK it was started with, while what an agent sees is what it was then, and from the
 * snapshot that is stored with it.
 * The preflight is run again first, since each start is a new set of sessions, and what it cost
 * is added to the manifest whether it passed or not. `maxRoundUsd` replaces the budget of the
 * round when it is given.
 */
export async function resumeRound(options: ResumeRoundOptions): Promise<RanRound> {
  const harness: Harness = { ...HARNESS, ...options.harness }
  const log = options.log ?? ((line: string) => console.error(line))
  const key = keyOf(process.env)

  const file = join(options.out, STORED.manifest)
  let stored: Manifest
  try {
    stored = parseManifest(await readFile(file, 'utf8'))
  } catch (error) {
    throw new Error(`${options.out} holds no round that can be continued: its manifest could not be read.`, { cause: error })
  }
  if (stored.superseded !== undefined) throw new Error(`The round "${stored.round}" was superseded on ${stored.superseded.date}, and is not continued: ${stored.superseded.reason}`)
  if (stored.model !== options.model) throw new Error(`The round "${stored.round}" was started with the model "${stored.model}", and the eval is of "${options.model}": it is not continued.`)
  if (stored.effort !== options.effort) throw new Error(`The round "${stored.round}" was started with ${stored.effort === undefined ? 'no effort set' : `the effort "${stored.effort}"`}, and the eval is of ${options.effort === undefined ? 'no effort set' : `"${options.effort}"`}: it is not continued.`)
  if ((await harness.agentFacingHash()) !== stored.agentFacingHash)
    throw new Error(`What an agent sees is not what it was when the round "${stored.round}" was started, so the round is not continued: its remaining runs would be runs of something else. Run a new round.`)
  const sdk = await sdkVersion()
  if (sdk !== stored.sdkVersion) throw new Error(`The round "${stored.round}" was started with version ${stored.sdkVersion} of the SDK, and the one installed is ${sdk}: it is not continued with another agent harness.`)
  const snapshot = await harness.readSnapshot(join(options.out, STORED.snapshot))
  if (snapshot.hash !== stored.snapshotHash) throw new Error(`The snapshot stored with the round "${stored.round}" is not the one its manifest names, so the round is not continued.`)

  const cells = await cellsOf(stored.tasks, stored.runsPerCell)
  const maxRoundUsd = options.maxRoundUsd ?? stored.maxRoundUsd
  const ledger = ledgerOf(file, stored)

  const corepackHome = await harness.preparePnpm(snapshot)
  try {
    const checked = await preflight({ query: options.query, snapshot, model: options.model, ...(stored.effort === undefined ? {} : { effort: stored.effort }), corepackHome, harness })
    const commit = await harness.commit()
    await ledger.change((manifest) => ({
      ...manifest,
      ...(maxRoundUsd === undefined ? {} : { maxRoundUsd }),
      ...(checked.ok ? { preflight: checked, resumed: [...manifest.resumed, { date: today(), commit }] } : {}),
      cost: { ...manifest.cost, preflightUsd: [...manifest.cost.preflightUsd, ...preflightCosts(checked)] },
    }))
    if (!checked.ok) throw preflightFailure(stored.round, checked)

    const context: Context = { query: options.query, round: stored.round, model: stored.model, effort: stored.effort, limits: stored.limits, out: options.out, harness, snapshot, key, corepackHome, ledger, maxRoundUsd, log }
    const ended = await runCells(context, cells, options.concurrency)
    return { manifest: ledger.manifest, ...ended }
  } finally {
    await rm(corepackHome, { recursive: true, force: true })
  }
}
