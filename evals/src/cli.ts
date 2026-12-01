import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, parseEnv } from 'node:util'
import { ARMS } from './arms.ts'
import { freeze as freezeFiles, FREEZE_FILE, freezeHashes, readFreezeHistory } from './freeze.ts'
import { renderRound } from './render.ts'
import { EFFORT, HARNESS, MODEL, NO_FREEZE, notReady, preflight, resumeRound, runRound, today } from './runner/index.ts'
import type { Query, RanRound } from './runner/index.ts'
import { scoreRun } from './scorer/index.ts'
import { checkRound, scoreRound } from './scorer/score-round.ts'
import type { Shard } from './scorer/score-round.ts'
import { createSnapshot, fillStore, readSnapshot, writeLockfiles } from './snapshot.ts'
import type { Snapshot } from './snapshot.ts'
import { nextPilotName, parseManifest, parseRunRecord, runDir, serializeManifest, serializeRunRecord, serializeRunScore, STORED } from './store.ts'
import type { Limits } from './store.ts'
import { TASKS } from '../tasks/index.ts'
import { loadTask, TASK_IDS } from './tasks.ts'
import { createWorkspace } from './workspace.ts'
import type { WorkspaceOptions } from './workspace.ts'

// The `evals` command: `pnpm evals <command>` in this package. Results go to stdout as JSON and
// everything else to stderr. The exit code is 0 when it went well, 1 when it failed, and 2 when
// it was not asked for in a way that can be done.

/** What a run of the pilot is held to when nothing else is said: wide, since the pilot is what the limits of a round are set from. */
const PILOT_LIMITS = { maxTurns: 100, maxMinutes: 30, maxCostUsd: 10 } as const satisfies Limits

const RUNS_PER_CELL = 3
const CONCURRENCY = 2

const USAGE = `Usage: pnpm evals <command>

  pnpm evals snapshot --out <dir>
      Make a snapshot in <dir>: @varde/tokens, @varde/vue and @varde/agent packed as they are
      built, the starter, the data of every task, and the lockfiles workspaces install from,
      which are the ones committed in \`evals/locks\`. No version is resolved: a committed
      lockfile that does not fit what the starter and the packages depend on is an error.
      The directory is made, and must be empty if it is there. Build first: \`pnpm build\`.

  pnpm evals lock
      Write the lockfiles in \`evals/locks\` again, one for each set of packages a workspace
      installs. The versions they have are kept, and what they lack is resolved, which may ask
      the registry. Run it when the starter or a package of Varde depends on something new,
      and commit what it writes: the lockfiles are among the frozen files. Build first.

  pnpm evals workspace --arm <arm> --task <id> --out <dir> [--snapshot <dir>]
      Make a workspace in <dir>, which must not exist: the starter with the packages installed,
      and the data of the task. <arm> is \`baseline\`, \`agent-layer\` or \`scoring\`.
      Without \`--snapshot\`, the packages are packed as they are built now, into \`.work/snapshots\`.
      Make it outside the repository when an agent is to work in it: an agent reads the
      instruction files of every directory above the one it is started in.

  pnpm evals score --files <dir> --task <id> [--snapshot <dir>] [--screenshot <file>]
      Score one run: <dir> holds what it wrote, \`pages/<id>.vue\` and \`components/<id>/\`.
      Prints the result of the five checks. It is scored in a workspace of its own, made from
      the snapshot and removed afterwards. Without \`--snapshot\`, as for \`workspace\`.
      \`--screenshot\` writes a picture of the screen, when the run builds.

  pnpm evals score --round <round> [--shard <i>/<n>] [--check] [--in <dir>] [--freeze <file>]
      Score every stored run of the round \`runs/<round>\`, each against the snapshot of the
      round: \`score.json\` and \`screenshot.png\` are written beside the files of each run.
      With \`--shard\`, part <i> of <n> of the runs. A run the harness failed, and a run the
      model refused, is not scored. When every run has its score, the round is written as
      numbers: \`scores.json\`, in the directory of the round, with the hash of what scored it.
      A round that stopped before its end has its stored runs scored, and no \`scores.json\`.
      With \`--check\`, nothing is written: the runs are scored again and held against what is
      stored. Exit code 1 when a \`score.json\` or \`scores.json\` is not what scoring gives
      with the files that score as they are now, when what an agent saw in the round is of no
      entry of \`evals/freeze.json\`, when the files are not those of its latest entry, or
      when the round is of another model than ${MODEL}, when a run that another model
      answered is counted in a share, or when a run of the round is not stored. A run whose
      files name something outside its workspace fails nothing and is named, here and by
      \`score --round\`, so that its files are read before they are committed. It refuses to
      check anything when there is no \`evals/freeze.json\` with an entry in it.
      \`--in\` is the directory the rounds are stored in, when it is not \`runs\`, and
      \`--freeze\` the freeze file, when it is not \`evals/freeze.json\`: for trying the
      command on a round that is not one of the repository.

  pnpm evals freeze --name <name> [--out <file>]
      Freeze the files as they are now: add an entry named <name> (lower-case letters, digits
      and hyphens) to the history in \`evals/freeze.json\` (or <file>), with today's date and
      the hashes of two groups of files. What an agent sees: the brief and the data of every
      task, the starter with the lockfiles it is installed from, the arms, what a session is
      given, may do and is told, and the READMEs and instructions an agent reads. What scores:
      the acceptance checks of every task, the list of the tasks with the split, the helpers
      of the checks, the scorer with what it is run with, and the lockfile of the repository.
      An entry holds the hash of the entry before it, is never changed, and a name that is
      taken is refused. The first entry is made when the project
      owner has approved the files, and a later one only by the rules for changes in
      \`evals/README.md\`.

  pnpm evals supersede --round <round> --reason <text> [--as <name>] [--in <dir>]
      Set a stored round aside, when something an agent saw in it was wrong and it is run
      again as another round: write into its manifest that it is superseded, when and why,
      and with \`--as\` give it another name. A superseded round is kept as it is stored. A
      check holds it to the entry of the freeze it was run under and to nothing there is now,
      scores it again never, and it is not continued. Say why in \`evals/CHANGELOG.md\` too.

  pnpm evals render (--round <round> | --all) [--out <dir>] [--base <path>] [--in <dir>]
      Write the screens of the round \`runs/<round>\`, or with \`--all\` of every stored round
      that is not superseded, as static files a site can show: for each
      stored run that ended as \`completed\` or \`capped\` and built when it was scored, the
      application with the run's files, generated with \`nuxt generate\` to be served from
      \`<base>runs/<round>/<task>/<arm>/<n>/\`, in <dir>/<round>/<task>/<arm>/<n>/. <dir> is
      \`apps/site/public/runs\` unless it is given, and <base> is \`/\`: the path the site is
      served from. Each run is built in a workspace of its own made from the snapshot of the
      round, as it is when it is scored, and one that was rendered from the same files is not
      rendered again. The application renders in the browser, so \`?scenario=\` in the
      address of the page of the task chooses the scenario. Score the round first. Exit code 1 when a run that
      built when it was scored could not be generated.

  The commands below start agents, which calls the API, with the model ${MODEL} and the
  effort "${EFFORT}", the same in both arms. They are the only commands that read
  the file \`.env\` at the root of the repository, and they take the key from it and nothing
  else. Each refuses to start without \`ANTHROPIC_API_KEY\`, unless the files
  are those of the latest entry of \`evals/freeze.json\`, or with uncommitted changes, and says
  which.

  pnpm evals preflight
      Start one session in each arm and print what each reports: its skills, MCP servers and
      tools, whether its instructions were loaded, which model answered, and what the session
      cost. Exit code 1 when an arm is not what it is to be, or another model than ${MODEL}
      answered.

  pnpm evals pilot [--name <round>] [--max-turns <n>] [--max-minutes <n>] [--max-cost-usd <n>]
                   [--max-round-usd <n>]
      Run the task \`smoke\` once in each arm, store it as the round \`runs/<round>\` (the
      next \`pilot-<n>\` that is free, unless it is named), and print what each run cost and how long it took. The limits are
      wide unless they are given: ${PILOT_LIMITS.maxTurns} turns, ${PILOT_LIMITS.maxMinutes} minutes and ${PILOT_LIMITS.maxCostUsd} USD for a run.

  pnpm evals round --name <round> --max-turns <n> --max-minutes <n> [--max-cost-usd <n>]
                   [--max-round-usd <n>] [--runs <n>] [--tasks <id,id,…>] [--concurrency <n>]
      Run a round and store it in \`runs/<round>\`, which must not exist: every task of the eval
      (or the ones named) in both arms, ${RUNS_PER_CELL} runs of each (or \`--runs\`), ${CONCURRENCY} at a time (or
      \`--concurrency\`). The limits are the ones set after the pilot. \`--max-cost-usd\` caps
      one attempt of one run. \`--max-round-usd\` is a budget for the whole round: once what
      every session of it has cost has reached it, no more runs are started, and the round can
      be continued. Nothing is scored, and no run that goes wrong ends the round.

  pnpm evals round --resume <round> [--max-round-usd <n>] [--concurrency <n>]
      Continue the round stored in \`runs/<round>\`: run every run of it that has no run stored
      that can be counted, with the model, the limits, the tasks and the snapshot it was
      started with. \`--max-round-usd\` replaces its budget. What is uncommitted under
      \`runs/<round>\` is no obstacle to this command.`

const OK = 0
const FAILED = 1
const BAD_USAGE = 2

/** What was asked for cannot be done as it was asked: why, and the usage, on stderr. */
class UsageError extends Error {}

/** What was wrong is printed with the result, and the command fails. */
class NotOk extends Error {
  readonly result: unknown

  constructor(result: unknown, message: string) {
    super(message)
    this.result = result
  }
}

/** Where the snapshots are kept that a command packs when it is given none, each in a directory named by its hash. */
const SNAPSHOTS = fileURLToPath(new URL('../.work/snapshots', import.meta.url))

/** Where the rounds are stored, each in a directory named by the round. */
const RUNS = fileURLToPath(new URL('../runs', import.meta.url))

/** Where the screens of the rounds are rendered to, when no other directory is given: the public files of the documentation site. */
const RENDERED_RUNS = fileURLToPath(new URL('../../apps/site/public/runs', import.meta.url))

const ARM_NAMES: WorkspaceOptions['arm'][] = [...Object.values(ARMS).map((arm) => arm.id), 'scoring']

/**
 * A path as it was given, from the directory the command was typed in. pnpm runs a script in the
 * directory of its package, and says in `INIT_CWD` where it was started.
 */
function fromWhereItWasRun(path: string): string {
  return resolve(process.env.INIT_CWD ?? process.cwd(), path)
}

/** The options of a command, and its flags, which take no value. One the command does not have, or anything beside them, is bad usage. */
function parse<const Names extends string, const Flags extends string = never>(args: string[], names: readonly Names[], flags: readonly Flags[] = []): Partial<Record<Names, string>> & Partial<Record<Flags, boolean>> {
  try {
    const options = Object.fromEntries([...names.map((name) => [name, { type: 'string' as const }]), ...flags.map((flag) => [flag, { type: 'boolean' as const }])])
    const { values } = parseArgs({ args, options, allowPositionals: false })
    return values as Partial<Record<Names, string>> & Partial<Record<Flags, boolean>>
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error), { cause: error })
  }
}

function required(value: string | undefined, name: string): string {
  if (value === undefined || value === '') throw new UsageError(`\`--${name}\` is missing.`)
  return value
}

async function lock(args: string[]): Promise<unknown> {
  parse(args, [])
  return { written: await writeLockfiles() }
}

async function snapshot(args: string[]): Promise<unknown> {
  const values = parse(args, ['out'])
  return createSnapshot(fromWhereItWasRun(required(values.out, 'out')))
}

/**
 * The snapshot in a directory that was named, or, when none was, the packages as they are built
 * now. Those are packed into a directory of their own and kept under the hash of what was packed,
 * so a command never takes away a snapshot that another command, started at the same time, reads.
 */
async function snapshotIn(named: string | undefined): Promise<Snapshot> {
  if (named !== undefined) {
    const read = await readSnapshot(fromWhereItWasRun(named))
    await fillStore(read)
    return read
  }
  await mkdir(SNAPSHOTS, { recursive: true })
  const packing = await mkdtemp(join(SNAPSHOTS, 'packing-'))
  try {
    const kept = join(SNAPSHOTS, (await createSnapshot(packing)).hash)
    // Moved into place whole. When the same snapshot is kept already, that one is used.
    await rename(packing, kept).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOTEMPTY' && error.code !== 'EEXIST') throw error
    })
    return await readSnapshot(kept)
  } finally {
    await rm(packing, { recursive: true, force: true })
  }
}

async function workspace(args: string[]): Promise<unknown> {
  const values = parse(args, ['arm', 'task', 'out', 'snapshot'])
  const arm = ARM_NAMES.find((name) => name === required(values.arm, 'arm'))
  if (arm === undefined) throw new UsageError(`"${values.arm}" is not an arm. The arms are ${ARM_NAMES.join(', ')}.`)
  const task = required(values.task, 'task')
  const dir = fromWhereItWasRun(required(values.out, 'out'))

  return createWorkspace({ dir, snapshot: await snapshotIn(values.snapshot), arm, task })
}

/** A whole number above zero, or bad usage. */
function positive(value: string, name: string, whole = true): number {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0 || (whole && !Number.isInteger(number))) throw new UsageError(`\`--${name}\` is ${whole ? 'a whole number' : 'a number'} above zero, and not "${value}".`)
  return number
}

/** The directory a round is stored in, by its name: lower-case letters, digits and hyphens. In `runs`, unless another directory is given. */
function roundDir(name: string, runs: string = RUNS): string {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) throw new UsageError(`"${name}" is not the name of a round: lower-case letters, digits and hyphens.`)
  return join(runs, name)
}

function shardOf(value: string | undefined): { shard?: Shard } {
  if (value === undefined) return {}
  const [, index, of] = /^(\d+)\/(\d+)$/.exec(value) ?? []
  const shard = { index: Number(index), of: Number(of) }
  if (index === undefined || shard.index < 1 || shard.index > shard.of) throw new UsageError(`\`--shard\` is \`<i>/<n>\`, part <i> of <n> from 1, and not "${value}".`)
  return { shard }
}

/**
 * Scores the stored runs of a round and writes the scores, or, with `--check`, scores them again
 * and fails when what is stored is not what that gives.
 */
async function scoreStoredRound(round: string, values: { shard?: string; in?: string; freeze?: string; check?: boolean }): Promise<unknown> {
  const dir = roundDir(round, values.in === undefined ? RUNS : fromWhereItWasRun(values.in))
  const shard = shardOf(values.shard)

  if (values.check !== true) {
    if (values.freeze !== undefined) throw new UsageError('`--freeze` is for `--check`.')
    const scored = await scoreRound({ dir, ...shard, scoringHash: (await freezeHashes()).scoring.hash })
    console.error(scored.scoresWritten ? `\`${STORED.scores}\` of the round "${round}" was written.` : `\`${STORED.scores}\` of the round "${round}" was not written: ${scored.unscored.length} of its runs have no score yet.`)
    for (const note of scored.notes) console.error(note)
    return scored.runs
  }

  // Nothing of a round is checked against files that were never frozen.
  const history = await readFreezeHistory(values.freeze === undefined ? FREEZE_FILE : fromWhereItWasRun(values.freeze))
  if (history === undefined || history.length === 0) throw new Error(`The round "${round}" was not checked. ${NO_FREEZE}`)
  const { problems, notes } = await checkRound({ dir, ...shard, history, now: await freezeHashes(), model: MODEL })
  for (const note of notes) console.error(note)
  const checked = { round, ok: problems.length === 0, problems, notes }
  if (!checked.ok) throw new NotOk(checked, `The round "${round}" is not what is stored of it.`)
  return checked
}

async function score(args: string[]): Promise<unknown> {
  const values = parse(args, ['files', 'task', 'snapshot', 'screenshot', 'round', 'shard', 'in', 'freeze'], ['check'])
  if (values.round !== undefined) {
    if (values.files !== undefined || values.task !== undefined || values.snapshot !== undefined || values.screenshot !== undefined)
      throw new UsageError('`--round` scores the stored runs of a round, and takes `--shard`, `--check`, `--in` and `--freeze` only.')
    return scoreStoredRound(values.round, values)
  }
  for (const name of ['shard', 'check', 'in', 'freeze'] as const) if (values[name] !== undefined) throw new UsageError(`\`--${name}\` is for \`--round\`.`)
  const files = fromWhereItWasRun(required(values.files, 'files'))
  const id = required(values.task, 'task')
  if (!TASK_IDS.includes(id)) throw new UsageError(`"${id}" is not a task. The tasks are ${TASK_IDS.join(', ')}.`)
  const screenshot = values.screenshot === undefined ? {} : { screenshot: fromWhereItWasRun(values.screenshot) }

  const workDir = await mkdtemp(join(tmpdir(), 'varde-evals-score-'))
  try {
    return serializeRunScore(await scoreRun({ files, task: await loadTask(id), snapshot: await snapshotIn(values.snapshot), workDir, ...screenshot })).trimEnd()
  } finally {
    await rm(workDir, { recursive: true, force: true })
  }
}

/**
 * Renders the screens of a stored round as static files, or of every stored round that is not
 * superseded, and fails when a run that built could not be generated.
 */
async function render(args: string[]): Promise<unknown> {
  const values = parse(args, ['round', 'out', 'base', 'in'], ['all'])
  const runsDir = values.in === undefined ? RUNS : fromWhereItWasRun(values.in)
  const out = values.out === undefined ? RENDERED_RUNS : fromWhereItWasRun(values.out)
  const base = values.base ?? '/'
  if (!/^\/(?:[A-Za-z0-9._~-]+\/)*$/.test(base)) throw new UsageError(`\`--base\` is a path with a slash at both ends, such as \`/\` or \`/varde/\`, and not "${base}".`)
  if ((values.all === true) === (values.round !== undefined)) throw new UsageError('`render` takes `--round <round>` or `--all`, and not both.')

  let names = [required(values.all === true ? 'all' : values.round, 'round')]
  if (values.all === true) {
    // Every stored round but the ones that were set aside: a superseded round is shown as that, with no screen.
    names = []
    for (const name of (await readdir(runsDir).catch(() => [])).sort()) {
      const text = await readFile(join(runsDir, name, STORED.manifest), 'utf8').catch(() => undefined)
      if (text !== undefined && parseManifest(text).superseded === undefined) names.push(name)
    }
  }

  const rounds = []
  for (const round of names) {
    const runs = await renderRound({
      dir: roundDir(round, runsDir),
      out,
      base,
      onRun: (run) => console.error(`${round}/${run.task}/${run.arm}/${run.n}: ${run.status}${run.why === undefined ? '' : ` (${run.why.split('\n')[0]})`}`),
    })
    const count = (status: string): number => runs.filter((run) => run.status === status).length
    rounds.push({ round, rendered: count('rendered'), cached: count('cached'), skipped: count('skipped'), failed: count('failed'), runs })
  }
  const failed = rounds.reduce((sum, round) => sum + round.failed, 0)
  const result = { out, base, rounds }
  if (failed > 0) throw new NotOk(result, `${failed} of the runs built when they were scored and could not be generated.`)
  return result
}

/** The file the key is read from, when the command was given one: `--key-file=<file>`, before the name of the command. */
let keyFile: string | undefined

/**
 * Reads the key from the file the command was given, into the environment of this process. Only
 * a command that starts agents does this, and it takes the key and nothing else from the file.
 * Every other command, scoring among them, runs without the file being opened: scoring runs what
 * an agent wrote, and what is not in the process cannot be taken from it. A key that is in the
 * environment already is left, and a file that is not there is no error: the command then says
 * that there is no key.
 */
async function loadKey(): Promise<void> {
  if (keyFile === undefined || (process.env.ANTHROPIC_API_KEY?.trim() ?? '') !== '') return
  let text: string
  try {
    text = await readFile(keyFile, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw new Error(`The file the key is read from, ${keyFile}, could not be read.`, { cause: error })
  }
  const key = parseEnv(text).ANTHROPIC_API_KEY
  if (key !== undefined) process.env.ANTHROPIC_API_KEY = key
}

/**
 * The `query` of the SDK, for a command that starts agents. It is given only when a round may
 * start, and it is an error that says every reason when it may not. The SDK is loaded here, and
 * by no command that does not call the API.
 */
async function queryWhenReady(continued?: string): Promise<Query> {
  await loadKey()
  const reasons = await notReady(undefined, continued)
  if (reasons.length > 0) throw new Error(`Nothing was started:\n${reasons.map((reason) => `- ${reason}`).join('\n')}`)
  return (await import('@anthropic-ai/claude-agent-sdk')).query
}

/** The limits a command was given, over the ones it has when it was given none. */
function limitsOf(values: Partial<Record<'max-turns' | 'max-minutes' | 'max-cost-usd', string>>, otherwise?: Limits): Limits {
  const maxCostUsd = values['max-cost-usd'] === undefined ? otherwise?.maxCostUsd : positive(values['max-cost-usd'], 'max-cost-usd', false)
  return {
    maxTurns: values['max-turns'] === undefined && otherwise ? otherwise.maxTurns : positive(required(values['max-turns'], 'max-turns'), 'max-turns'),
    maxMinutes: values['max-minutes'] === undefined && otherwise ? otherwise.maxMinutes : positive(required(values['max-minutes'], 'max-minutes'), 'max-minutes', false),
    ...(maxCostUsd === undefined ? {} : { maxCostUsd }),
  }
}

/**
 * What a round that was just run, or continued, came to: whether every run of it is stored and
 * can be counted, what every session of it cost in all, and how each stored run went, in the
 * order of the manifest. `attemptsUsd` is what each attempt of a run cost, the stored one last.
 */
async function ranIn(out: string, { manifest, pending, stopped }: RanRound): Promise<Record<string, unknown>> {
  const runs: unknown[] = []
  for (const task of manifest.tasks) {
    for (const arm of Object.values(ARMS)) {
      for (let n = 1; n <= manifest.runsPerCell; n++) {
        const attemptsUsd = manifest.cost.attemptsUsd[`${task}/${arm.id}/${n}`] ?? []
        const text = await readFile(join(runDir(out, task, arm.id, n), STORED.run), 'utf8').catch(() => undefined)
        if (text === undefined) {
          runs.push({ task, arm: arm.id, n, outcome: 'not run', attemptsUsd })
          continue
        }
        const record = parseRunRecord(text)
        runs.push({ task, arm: arm.id, n, outcome: record.outcome, attempts: record.attempts, turns: record.turns, durationMs: record.durationMs, costUsd: record.costUsd, attemptsUsd, apiRetries: record.apiRetries, rateLimitWaits: record.rateLimitWaits, reachesOutside: record.reachesOutside })
        if (record.reachesOutside.length > 0) console.error(`${task}/${arm.id}/${n} wrote files that name something outside its workspace: ${record.reachesOutside.join('; ')}. Read its \`${STORED.files}/\` before it is committed.`)
      }
    }
  }
  if (stopped === 'budget') console.error(`The round "${manifest.round}" stopped: what it has cost, ${manifest.cost.totalUsd} USD, has reached its budget of ${manifest.maxRoundUsd} USD. \`pnpm evals round --resume ${manifest.round} --max-round-usd <n>\` continues it.`)
  else if (pending.length > 0) console.error(`${pending.length} of the runs of the round "${manifest.round}" ${pending.length === 1 ? 'has' : 'have'} no run that can be counted. \`pnpm evals round --resume ${manifest.round}\` makes them again.`)
  return { round: manifest.round, whole: pending.length === 0, pending, ...(stopped === undefined ? {} : { stopped }), costUsd: { total: manifest.cost.totalUsd, preflight: manifest.cost.preflightUsd }, runs }
}

const budgetOf = (value: string | undefined): { maxRoundUsd?: number } => (value === undefined ? {} : { maxRoundUsd: positive(value, 'max-round-usd', false) })

/**
 * Sets a stored round aside: marks it as superseded, with the reason, in its manifest, and with
 * `--as` gives it another name, in its directory, its manifest and the record of every run.
 * Nothing else of it is changed. It starts no agent.
 */
async function supersede(args: string[]): Promise<unknown> {
  const values = parse(args, ['round', 'as', 'reason', 'in'])
  const runs = values.in === undefined ? RUNS : fromWhereItWasRun(values.in)
  const from = roundDir(required(values.round, 'round'), runs)
  const name = values.as ?? required(values.round, 'round')
  const to = roundDir(name, runs)
  const reason = required(values.reason, 'reason').trim()

  const file = join(from, STORED.manifest)
  const manifest = parseManifest(await readFile(file, 'utf8').catch((error: unknown) => {
    throw new Error(`${from} holds no round: its manifest could not be read.`, { cause: error })
  }))
  if (manifest.superseded !== undefined) throw new Error(`The round "${manifest.round}" is superseded already, since ${manifest.superseded.date}.`)
  if (to !== from && (await readdir(to).then(() => true, () => false))) throw new Error(`${to} exists already, so the round was not given that name.`)

  await writeFile(file, serializeManifest({ ...manifest, round: name, superseded: { date: today(), reason } }))
  for (const task of manifest.tasks)
    for (const arm of Object.values(ARMS))
      for (let n = 1; n <= manifest.runsPerCell; n++) {
        const record = join(runDir(from, task, arm.id, n), STORED.run)
        const text = await readFile(record, 'utf8').catch(() => undefined)
        if (text !== undefined) await writeFile(record, serializeRunRecord({ ...parseRunRecord(text), round: name }))
      }
  if (to !== from) await rename(from, to)
  return { round: name, superseded: { date: today(), reason } }
}

async function pilot(args: string[]): Promise<unknown> {
  const values = parse(args, ['name', 'max-turns', 'max-minutes', 'max-cost-usd', 'max-round-usd'])
  const round = values.name ?? nextPilotName(await readdir(RUNS).catch(() => []))
  const out = roundDir(round)
  const limits = limitsOf(values, PILOT_LIMITS)
  const budget = budgetOf(values['max-round-usd'])

  const ran = await runRound({ query: await queryWhenReady(), round, tasks: ['smoke'], runsPerCell: 1, model: MODEL, effort: EFFORT, limits, out, concurrency: CONCURRENCY, ...budget })
  return { limits, ...(await ranIn(out, ran)) }
}

async function round(args: string[]): Promise<unknown> {
  const values = parse(args, ['name', 'resume', 'max-turns', 'max-minutes', 'max-cost-usd', 'max-round-usd', 'runs', 'tasks', 'concurrency'])
  const budget = budgetOf(values['max-round-usd'])
  const concurrency = values.concurrency === undefined ? CONCURRENCY : positive(values.concurrency, 'concurrency')

  if (values.resume !== undefined) {
    for (const name of ['name', 'max-turns', 'max-minutes', 'max-cost-usd', 'runs', 'tasks'] as const)
      if (values[name] !== undefined) throw new UsageError(`\`--${name}\` is not for \`--resume\`: a round is continued with what it was started with.`)
    const out = roundDir(values.resume)
    const ran = await resumeRound({ query: await queryWhenReady(`evals/runs/${values.resume}`), out, model: MODEL, effort: EFFORT, concurrency, ...budget })
    return { manifest: ran.manifest, ...(await ranIn(out, ran)) }
  }

  const name = required(values.name, 'name')
  const out = roundDir(name)
  const limits = limitsOf(values)
  // The tasks of the eval. `smoke` is what the harness is tried on, and is run by the pilot.
  const everyTask = TASKS.filter((task) => task.split !== 'harness').map((task) => task.id)
  const tasks = values.tasks === undefined ? everyTask : values.tasks.split(',')
  const unknown = tasks.filter((id) => !TASK_IDS.includes(id))
  if (unknown.length > 0 || tasks.length === 0) throw new UsageError(`${unknown.map((id) => `"${id}"`).join(', ') || 'Nothing'} is not a task. The tasks are ${TASK_IDS.join(', ')}.`)
  const runsPerCell = values.runs === undefined ? RUNS_PER_CELL : positive(values.runs, 'runs')

  const ran = await runRound({ query: await queryWhenReady(), round: name, tasks, runsPerCell, model: MODEL, effort: EFFORT, limits, out, concurrency, ...budget })
  return { manifest: ran.manifest, ...(await ranIn(out, ran)) }
}

async function preflightCommand(args: string[]): Promise<unknown> {
  parse(args, [])
  const query = await queryWhenReady()
  const snapshot = await snapshotIn(undefined)
  const corepackHome = await HARNESS.preparePnpm(snapshot)
  try {
    const checked = await preflight({ query, snapshot, model: MODEL, effort: EFFORT, corepackHome })
    if (!checked.ok) throw new NotOk(checked, 'The preflight failed.')
    return checked
  } finally {
    await rm(corepackHome, { recursive: true, force: true })
  }
}

async function freeze(args: string[]): Promise<unknown> {
  const values = parse(args, ['name', 'out'])
  const name = required(values.name, 'name')
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) throw new UsageError(`"${name}" is not the name of an entry: lower-case letters, digits and hyphens.`)
  const entry = await freezeFiles({ name, date: today(), file: values.out === undefined ? FREEZE_FILE : fromWhereItWasRun(values.out) })
  const counted = ({ hash, files }: { hash: string; files: Record<string, string> }) => ({ hash, files: Object.keys(files).length })
  return { name: entry.name, date: entry.date, agentFacing: counted(entry.agentFacing), scoring: counted(entry.scoring) }
}

/** A command gives what it prints: a text as it is, and anything else as JSON. */
const COMMANDS: Record<string, (args: string[]) => Promise<unknown>> = { snapshot, lock, workspace, score, render, freeze, supersede, pilot, round, preflight: preflightCommand }

async function main(given: string[]): Promise<number> {
  // Where the key is, when the script of the package says so. It is opened by the commands that start agents and by no other.
  const args = given.filter((arg) => !arg.startsWith('--key-file='))
  const file = given.find((arg) => arg.startsWith('--key-file='))?.slice('--key-file='.length)
  if (file !== undefined && file !== '') keyFile = resolve(file)
  const [name, ...rest] = args
  if (name === '--help' || name === '-h') {
    console.log(USAGE)
    return OK
  }
  try {
    const command = name === undefined ? undefined : COMMANDS[name]
    if (!command) throw new UsageError(name === undefined ? 'No command was given.' : `"${name}" is not a command.`)
    const result = await command(rest)
    console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2))
    return OK
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`${error.message}\n\n${USAGE}`)
      return BAD_USAGE
    }
    if (error instanceof NotOk) {
      console.log(JSON.stringify(error.result, null, 2))
      console.error(error.message)
      return FAILED
    }
    console.error(error instanceof Error ? error.message : String(error))
    return FAILED
  }
}

process.exitCode = await main(process.argv.slice(2))
