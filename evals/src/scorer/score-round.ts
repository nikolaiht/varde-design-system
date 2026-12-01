import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ARMS } from '../arms.ts'
import type { ArmId } from '../arms.ts'
import { changesSince } from '../freeze.ts'
import type { FreezeEntry, Frozen } from '../freeze.ts'
import { fillStore, readSnapshot } from '../snapshot.ts'
import { anotherModelAnswered, anotherModelWorked, modelMatches, parseManifest, parseRunRecord, parseRunScore, runDir, serializeRunScore, STORED } from '../store.ts'
import type { Manifest, Outcome, RunRecord } from '../store.ts'
import { loadTask } from '../tasks.ts'
import { aggregate, serializeScores } from './aggregate.ts'
import { scoreRun } from './score-run.ts'
import type { RunScore } from './types.ts'

// The stored runs of a round, scored one after the other, each in a workspace of its own made
// from the snapshot of the round. The score of a run is written beside its files, with a picture
// of the screen. One run's score does not depend on another's, so a round can be scored in parts.
// When every run has its score, the round is written as numbers, in `scores.json`, with the hash
// of what scored it.
//
// A stored round is checked the same way: scored again, with nothing written, and held against
// the scores that are stored with it and against the history of the freeze.

export interface Shard {
  /** Which part, from 1. */
  index: number
  /** How many parts the runs are dealt into. */
  of: number
}

export interface ScoreRoundOptions {
  /** The directory the round is stored in. */
  dir: string
  /** The part of the runs to score. Every run, without it. */
  shard?: Shard
  /** The hash of what scores, of the frozen files, as they are now: `scores.json` records it. */
  scoringHash: string
}

export interface ScoredRun {
  task: string
  arm: ArmId
  n: number
  outcome: Outcome
  /**
   * Whether the run passed every check. `null` for a run the harness failed: there is nothing of
   * the agent's to score. `false` for a run the model refused, which is not scored either: it
   * counts as a run that passed nothing.
   */
  passedAll: boolean | null
}

/** The runs of a part: every `of`-th run, in the order of task, arm and number. */
export function inShard<T>(runs: readonly T[], shard: Shard | undefined): T[] {
  return shard === undefined ? [...runs] : runs.filter((_, index) => index % shard.of === shard.index - 1)
}

interface StoredRun {
  task: string
  arm: ArmId
  n: number
  /** The directory the run is stored in. */
  dir: string
  record: RunRecord
}

/** Only a run that ended by itself, or at a limit, left files that say anything of the agent. */
const scoredOnItsFiles = (outcome: Outcome): boolean => outcome === 'completed' || outcome === 'capped'

const nameOf = (run: { task: string; arm: ArmId; n: number }): string => `${run.task}/${run.arm}/${run.n}`

async function manifestOf(dir: string): Promise<Manifest> {
  let text: string
  try {
    text = await readFile(join(dir, STORED.manifest), 'utf8')
  } catch (error) {
    throw new Error(`${dir} holds no round: its manifest could not be read.`, { cause: error })
  }
  return parseManifest(text)
}

/**
 * Every run the manifest says the round has and that is stored, with its record, in the order of
 * task, arm and number, and the names of the ones that are not stored: a round that stopped
 * before its end has some, and what it has stored is scored all the same.
 *
 * A record says which run it is of, and so does the directory it is in. It is an error when the
 * two differ: a record that was put in the place of another would be counted as that one.
 */
async function runsOf(dir: string, manifest: Manifest): Promise<{ runs: StoredRun[]; missing: string[] }> {
  const all = manifest.tasks
    .flatMap((task) => Object.values(ARMS).flatMap((arm) => Array.from({ length: manifest.runsPerCell }, (_, index) => ({ task, arm: arm.id, n: index + 1 }))))
    .sort((a, b) => (a.task !== b.task ? (a.task < b.task ? -1 : 1) : a.arm !== b.arm ? (a.arm < b.arm ? -1 : 1) : a.n - b.n))

  const runs: StoredRun[] = []
  const missing: string[] = []
  for (const run of all) {
    const at = runDir(dir, run.task, run.arm, run.n)
    const text = await storedText(join(at, STORED.run))
    if (text === undefined) {
      missing.push(nameOf(run))
      continue
    }
    const record = parseRunRecord(text)
    if (record.round !== manifest.round || record.task !== run.task || record.arm !== run.arm || record.n !== run.n)
      throw new Error(`The record stored as ${nameOf(run)} of the round "${manifest.round}" says it is ${nameOf(record)} of the round "${record.round}".`)
    runs.push({ ...run, dir: at, record })
  }
  return { runs, missing }
}

/** A stored text, or `undefined` when the file is not there. */
async function storedText(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

/** Scores one stored run in a workspace of its own, which is removed again. With `screenshot`, a picture of the screen is written there. */
async function scoreStored(run: StoredRun, snapshot: Awaited<ReturnType<typeof readSnapshot>>, screenshot?: string): Promise<RunScore> {
  const workDir = await mkdtemp(join(tmpdir(), 'varde-evals-score-'))
  try {
    return await scoreRun({ files: join(run.dir, STORED.files), task: await loadTask(run.task), snapshot, workDir, ...(screenshot === undefined ? {} : { screenshot }) })
  } finally {
    await rm(workDir, { recursive: true, force: true })
  }
}

/**
 * The round as numbers, as it is stored: from the record of every run and the score that is
 * stored of each. `unscored` names the runs that are to be counted and have no score yet. While
 * there is one, there are no numbers.
 */
async function scoresOf(manifest: Manifest, runs: readonly StoredRun[], missing: readonly string[], scoringHash: string): Promise<{ text?: string; unscored: string[] }> {
  const read: { record: RunRecord; score?: RunScore }[] = []
  // A run that is not stored has no score, and a round is not written as numbers without every run of it.
  const unscored: string[] = [...missing]
  for (const run of runs) {
    const text = scoredOnItsFiles(run.record.outcome) ? await storedText(join(run.dir, STORED.score)) : undefined
    if (text === undefined && scoredOnItsFiles(run.record.outcome)) unscored.push(nameOf(run))
    read.push({ record: run.record, ...(text === undefined ? {} : { score: parseRunScore(text) }) })
  }
  return unscored.length > 0 ? { unscored } : { text: serializeScores(aggregate(manifest.round, read, scoringHash)), unscored }
}

/**
 * What a person is told of a round beside what is wrong with it, one sentence for each run: the
 * runs whose files name something outside their workspace. Such a run is counted as its outcome
 * says, so this fails nothing. It is said so that the files of the run are read before they are
 * committed.
 */
export function roundNotes(records: readonly RunRecord[]): string[] {
  return records
    .filter((record) => record.reachesOutside.length > 0)
    .map((record) => `${nameOf(record)} wrote files that name something outside its workspace: ${record.reachesOutside.join('; ')}. Read its \`${STORED.files}/\` before it is committed: a build may have read what they name.`)
}

export interface ScoredRound {
  runs: ScoredRun[]
  /** What a person is told of the round beside its scores: see `roundNotes`. */
  notes: string[]
  /** Whether `scores.json` was written: it is when every run of the round is stored, and every one that is to be counted has its score. */
  scoresWritten: boolean
  /** The runs that have no score yet, each as `<task>/<arm>/<n>`: the ones that are not stored among them. */
  unscored: string[]
  /** The runs of the round that are not stored: the round stopped before they were made. */
  missing: string[]
}

/**
 * Scores the stored runs of a round, or a part of them, and writes `score.json` and
 * `screenshot.png` into the directory of each. A run that ended in `infra_error` or `refused` is
 * not scored. When every run then has its score, the round is written as numbers, in `scores.json`.
 */
export async function scoreRound(options: ScoreRoundOptions): Promise<ScoredRound> {
  const manifest = await manifestOf(options.dir)
  const snapshot = await readSnapshot(join(options.dir, STORED.snapshot))
  const { runs, missing } = await runsOf(options.dir, manifest)
  // The round may have been run on another machine: the workspaces are installed offline, from a store that has what they need.
  await fillStore(snapshot)

  const scored: ScoredRun[] = []
  for (const run of inShard(runs, options.shard)) {
    const { task, arm, n, record } = run
    if (!scoredOnItsFiles(record.outcome)) {
      scored.push({ task, arm, n, outcome: record.outcome, passedAll: record.outcome === 'refused' ? false : null })
      continue
    }
    // A run that does not build has no picture, so the one of an earlier scoring is not left to stand for it.
    await rm(join(run.dir, STORED.screenshot), { force: true })
    const score = await scoreStored(run, snapshot, join(run.dir, STORED.screenshot))
    await writeFile(join(run.dir, STORED.score), serializeRunScore(score))
    scored.push({ task, arm, n, outcome: record.outcome, passedAll: score.passedAll })
  }

  const { text, unscored } = await scoresOf(manifest, runs, missing, options.scoringHash)
  if (text !== undefined) await writeFile(join(options.dir, STORED.scores), text)
  return { runs: scored, notes: roundNotes(runs.map((run) => run.record)), scoresWritten: text !== undefined, unscored, missing }
}

/** What is known of the freeze when a round is checked. */
export interface FreezeState {
  /** Every entry of `evals/freeze.json`, the earliest first. */
  history: readonly FreezeEntry[]
  /** The frozen files as they are now. */
  now: Frozen
}

/**
 * What is wrong with a round before any of it is scored again. One sentence for each thing.
 *
 * - What an agent saw in the round was never frozen: the hash in its manifest is of no entry of
 *   the history. A round of an earlier entry is still a round of that entry: what an agent sees
 *   may have been changed since, and frozen again, and the round is known by its own hash.
 * - The files are not the ones of the latest entry: something was changed and not frozen.
 * A round that is marked as superseded is held to the first of these only: it is kept as what
 * was run, under the entry it was run under.
 *
 * - The round was run with another model than the one the eval is of, or a run that another
 *   model answered is counted in a share. Such a run is an `infra_error`, which is in no share,
 *   or a `refused` run in which the other model did no work, which is a refusal whichever model
 *   wrote it: `scores.json` lists both under `modelMismatches`, and neither is a problem. A
 *   `completed` or `capped` run with an answer of another model is one, since its score would be
 *   counted as a score of the model, and so is any counted run another model did work in.
 */
export function roundProblems(round: { manifest: Manifest; records: readonly RunRecord[]; model: string } & FreezeState): string[] {
  const { manifest, records, history, now, model } = round
  const problems: string[] = []
  const latest = history.at(-1)
  if (latest === undefined) problems.push('Nothing has been frozen: `evals/freeze.json` has no entry.')
  else {
    if (!history.some((entry) => entry.agentFacing.hash === manifest.agentFacingHash))
      problems.push('The round was run with files that were never frozen: the hash of what an agent sees in its manifest is of no entry of `evals/freeze.json`.')
    // A superseded round is a round of the entry it was run under, and of the model it was run with: it is held to nothing there is now.
    if (manifest.superseded === undefined) problems.push(...changesSince(latest, now))
  }
  if (manifest.superseded !== undefined) return problems
  if (manifest.model !== model) problems.push(`The round was run with the model "${manifest.model}", and the eval is of "${model}".`)
  for (const record of records) {
    const others = record.modelsReported.filter((reported) => !modelMatches(record.modelRequested, reported))
    if (record.modelRequested !== manifest.model) problems.push(`Model mismatch in ${nameOf(record)}: it asked for "${record.modelRequested}", and the round is of "${manifest.model}".`)
    if (anotherModelWorked(record) && record.outcome !== 'infra_error')
      problems.push(`Model mismatch in ${nameOf(record)}: another model than "${record.modelRequested}" did work in it (${record.modelsThatWorked.filter((worked) => !modelMatches(record.modelRequested, worked)).map((other) => `"${other}"`).join(', ')}), and it is counted as a \`${record.outcome}\` run all the same.`)
    else if (anotherModelAnswered(record) && scoredOnItsFiles(record.outcome))
      problems.push(`Model mismatch in ${nameOf(record)}: it asked for "${record.modelRequested}", was answered by ${others.map((other) => `"${other}"`).join(', ')}, and is counted as a \`${record.outcome}\` run all the same.`)
  }
  return problems
}

/** What is reported of the console when no problem was found there. */
const NO_CONSOLE_PROBLEMS = { count: 0, messages: [] }

/**
 * A score with what it reports of the console left out. A screen may write to the console from a
 * timer, so two scorings of the same files need not find the same there. What is found there is
 * reported and decides nothing, and it is not part of what a check holds against what is stored.
 */
function withoutConsole(score: RunScore): string {
  return serializeRunScore({ ...score, report: { ...score.report, consoleProblems: NO_CONSOLE_PROBLEMS } })
}

/** The numbers of a round with everything that comes from the console left out: what the runs report of it, and the count of the runs that had any. */
function numbersWithoutConsole(text: string): string {
  const numbers = JSON.parse(text) as { runsWithConsoleProblems?: unknown; runs: (RunScore & Record<string, unknown>)[] }
  delete numbers.runsWithConsoleProblems
  return JSON.stringify({ ...numbers, runs: numbers.runs.map((run) => ({ ...run, report: { ...run.report, consoleProblems: NO_CONSOLE_PROBLEMS } })) })
}

export interface CheckRoundOptions extends Omit<ScoreRoundOptions, 'scoringHash'>, FreezeState {
  /** The model the eval is of. */
  model: string
}

/** The numbers of a round with the hash of what scored them left out. */
function numbersWithoutScoringHash(text: string): string {
  const numbers = JSON.parse(text) as { scoringHash?: unknown }
  delete numbers.scoringHash
  return JSON.stringify(numbers)
}

/**
 * Checks a stored round, and gives what is wrong with it, one sentence for each thing: none when
 * it is what it says it is. With it, what a person is told of the round that is no fault of it:
 * see `roundNotes`. Nothing is written.
 *
 * What an agent saw in the round is an entry of the history of the freeze, the files are those of
 * its latest entry, and the round is of the model the eval is of. Every run, or every run of the
 * part, scored again from its stored files with the files that score as they are now, gives the
 * bytes of its `score.json`. And `scores.json` is the bytes the stored scores of all the runs
 * give, with the hash of what scores now. So when every part of a round is checked, every number
 * in `scores.json` has been found again with the checks that are frozen, and a round that was not
 * scored again after a change to what scores is found out.
 *
 * What a score reports of the console is left out of both: see `withoutConsole`.
 */
export async function checkRound(options: CheckRoundOptions): Promise<{ problems: string[]; notes: string[] }> {
  const manifest = await manifestOf(options.dir)
  const snapshot = await readSnapshot(join(options.dir, STORED.snapshot))
  const { runs, missing } = await runsOf(options.dir, manifest)
  if (manifest.superseded === undefined) await fillStore(snapshot)
  const problems = roundProblems({ manifest, records: runs.map((run) => run.record), history: options.history, now: options.now, model: options.model })
  if (manifest.superseded !== undefined) {
    // Kept as it is stored, and scored again by no check: what scores may have changed since, and it is not a round anything rests on.
    const { date, reason } = manifest.superseded
    return { problems, notes: [`The round "${manifest.round}" was superseded on ${date}, and is kept as it was stored, not scored again and not held to the files there are now: ${reason}`, ...roundNotes(runs.map((run) => run.record))] }
  }
  if (missing.length > 0) problems.push(`The round is not whole: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not stored. A round that stopped is continued with \`pnpm evals round --resume ${manifest.round}\`.`)

  for (const run of inShard(runs, options.shard)) {
    if (!scoredOnItsFiles(run.record.outcome)) continue
    const stored = await storedText(join(run.dir, STORED.score))
    if (stored === undefined) problems.push(`${nameOf(run)} has no \`${STORED.score}\`.`)
    else if (withoutConsole(parseRunScore(stored)) !== withoutConsole(await scoreStored(run, snapshot))) problems.push(`\`${STORED.score}\` of ${nameOf(run)} is not what scoring its stored files gives.`)
  }

  const committed = await storedText(join(options.dir, STORED.scores))
  const { text, unscored } = await scoresOf(manifest, runs, missing, options.now.scoring.hash)
  if (committed === undefined) problems.push(`The round has no \`${STORED.scores}\`.`)
  else if (text === undefined) problems.push(`\`${STORED.scores}\` cannot be made again: ${unscored.join(', ')} ${unscored.length === 1 ? 'has' : 'have'} no \`${STORED.score}\`.`)
  else {
    if ((JSON.parse(committed) as { scoringHash?: unknown }).scoringHash !== options.now.scoring.hash)
      problems.push(`\`${STORED.scores}\` was made with other files that score than the ones there are now: the round has not been scored again since they were changed.`)
    if (numbersWithoutScoringHash(numbersWithoutConsole(committed)) !== numbersWithoutScoringHash(numbersWithoutConsole(text))) problems.push(`\`${STORED.scores}\` is not what the stored scores of the runs give.`)
  }
  return { problems, notes: roundNotes(runs.map((run) => run.record)) }
}
