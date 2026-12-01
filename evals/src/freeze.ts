import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as z from 'zod'
import { TASKS } from '../tasks/index.ts'
import { NOT_THE_STARTER } from './snapshot.ts'

// The freeze: the files that decide what a round measures, with a hash of them, in two groups.
//
// What an agent sees: what it is asked, what it is given and what it may do. A round is tied to
// the hash of this group, which goes into its manifest. A change here makes earlier runs runs of
// something else, so it is followed by a new round.
//
// What scores: what a screen is held to. A change here changes no run, and is followed by scoring
// every stored round again from its stored files. `scores.json` records the hash of this group.
//
// `evals/freeze.json` is a history: every time the files are frozen an entry is added, and no
// entry is ever changed. A round is run and checked only while the files are those of the latest
// entry, and a round of an earlier entry is still known by the hash it was run under.
//
// An entry that was changed by hand is found out when the history is read. The hash of each group
// is made again from the files the entry lists, and each entry holds the hash of the entry before
// it, so an entry cannot be changed, taken out or put in without every entry after it being wrong.
// The latest entry has none after it: what holds it is that its hashes are those of its files,
// and that the file is committed.

/** The files of one group, each with its hash, and the hash of them all. */
export interface Hashed {
  /** SHA-256 of the path and the hash of each file, in the order of the paths. */
  hash: string
  /** SHA-256, as hexadecimal, of every file of the group, by its path from the repository with forward slashes. */
  files: Record<string, string>
}

/** The files that are frozen, as they are at one time. */
export interface Frozen {
  /** What an agent is asked, given and may do. */
  agentFacing: Hashed
  /** What a screen is held to. */
  scoring: Hashed
}

/** One time the files were frozen. */
export interface FreezeEntry extends Frozen {
  /** What the entry is called: lower-case letters, digits and hyphens. No two entries have the same name. */
  name: string
  /** ISO date, no time. */
  date: string
  /** The hash of the entry before this one: see `entryHash`. `null` in the first entry. */
  previous: string | null
}

const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url))

/** The file the history of the freeze is in, written by `pnpm evals freeze`. */
export const FREEZE_FILE: string = join(REPOSITORY, 'evals', 'freeze.json')

/** What an agent sees of each task, in its directory. */
const AGENT_FACING_OF_A_TASK = ['brief.md', 'data.ts']

/** What scores of each task. Its reference solution and its variants are in neither group: no agent sees them, and they decide no score. */
const SCORING_OF_A_TASK = ['acceptance.ts']

/** The starter: every file of it is what an agent is given. */
const STARTER = 'evals/starter'

/** The lockfiles a workspace is installed from: the version of everything the starter depends on. */
const LOCKS = 'evals/locks'

/**
 * The runner: every file of it. What a session is started with (its options, its environment,
 * the model), what an agent may do and is told, how a run is held against its arm, how it is
 * made again and how its end is named.
 */
const RUNNER = 'evals/src/runner'

/** What an agent sees beside the tasks, the starter, the lockfiles and the runner, as paths from the repository. */
const AGENT_FACING = [
  // The arms.
  'evals/src/arms.ts',
  // What an agent reads of the design system in both arms, and what `varde init` writes for one of them.
  'packages/vue/README.md',
  'packages/tokens/README.md',
  'packages/agent/src/init/templates.ts',
]

/** What scores beside the checks of the tasks and the scorer. A file is in one group and not in both. */
const SCORING = [
  // The tasks there are, and which of them are held out: what a share is a share of.
  'evals/tasks/index.ts',
  // What every acceptance check finds things with.
  'evals/src/tasks.ts',
  // What axe is run with, and which of its findings are violations: the `a11y` check.
  'packages/vue/e2e/checks.ts',
  // How the workspace a run is scored in is made, and from what.
  'evals/src/workspace.ts',
  'evals/src/snapshot.ts',
  'evals/src/tarball.ts',
  // How a score is written and read, and which model an answer is taken to be from.
  'evals/src/store.ts',
  // Which files these are.
  'evals/src/freeze.ts',
  // The versions of everything the scorer is run with, the browser and axe among them.
  'pnpm-lock.yaml',
]

/** The scorer: every file of it scores. */
const SCORER = 'evals/src/scorer'

/** Every file under a directory of the repository, as paths from the repository, but for what an install or a build leaves there. */
async function filesUnder(repository: string, directory: string): Promise<string[]> {
  const found: string[] = []
  for (const entry of await readdir(join(repository, directory), { withFileTypes: true })) {
    if (NOT_THE_STARTER.includes(entry.name)) continue
    const path = `${directory}/${entry.name}`
    if (entry.isDirectory()) found.push(...(await filesUnder(repository, path)))
    else found.push(path)
  }
  return found
}

/** The hash of a group: of the path and the hash of each of its files, in the order of the paths. */
export function hashOfFiles(files: Record<string, string>): string {
  const hash = createHash('sha256')
  for (const path of Object.keys(files).sort()) hash.update(`${path}\0${files[path]}\0`)
  return hash.digest('hex')
}

async function hashed(repository: string, paths: string[]): Promise<Hashed> {
  const files: Record<string, string> = {}
  for (const path of paths.sort()) files[path] = createHash('sha256').update(await readFile(join(repository, path))).digest('hex')
  return { hash: hashOfFiles(files), files }
}

const ofEveryTask = (files: string[]): string[] => TASKS.flatMap((task) => files.map((file) => `evals/tasks/${task.id}/${file}`))

/**
 * The files that are frozen as they are now: the hash of each, and the hash of each group. The
 * files are the ones of this repository, unless another directory that holds them at the same
 * paths is given.
 */
export async function freezeHashes(repository: string = REPOSITORY): Promise<Frozen> {
  return {
    agentFacing: await hashed(repository, [...ofEveryTask(AGENT_FACING_OF_A_TASK), ...(await filesUnder(repository, STARTER)), ...(await filesUnder(repository, LOCKS)), ...(await filesUnder(repository, RUNNER)), ...AGENT_FACING]),
    scoring: await hashed(repository, [...ofEveryTask(SCORING_OF_A_TASK), ...SCORING, ...(await filesUnder(repository, SCORER))]),
  }
}

/** Whether the files of two times are the same: both groups. */
export function sameFiles(a: Frozen, b: Frozen): boolean {
  return a.agentFacing.hash === b.agentFacing.hash && a.scoring.hash === b.scoring.hash
}

const sha256 = z.string().regex(/^[0-9a-f]{64}$/)
const HashedSchema: z.ZodType<Hashed> = z.strictObject({ hash: sha256, files: z.record(z.string(), sha256) })

/** The keys are in the order they are written in. */
const HistorySchema: z.ZodType<FreezeEntry[]> = z.array(
  z.strictObject({
    name: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    previous: sha256.nullable(),
    agentFacing: HashedSchema,
    scoring: HashedSchema,
  }),
)

const written = (history: FreezeEntry[]): string => `${JSON.stringify(HistorySchema.parse(history), null, 2)}\n`

/**
 * The hash of an entry: of its name, its date, the hash of the entry before it and the hashes of
 * its two groups. The entry after it holds this, so the entries are a chain.
 */
export function entryHash(entry: FreezeEntry): string {
  return createHash('sha256').update(JSON.stringify([entry.name, entry.date, entry.previous, entry.agentFacing.hash, entry.scoring.hash])).digest('hex')
}

/** The entry that comes after a history: with the hash of its last entry. */
export function entryAfter(history: readonly FreezeEntry[], entry: Omit<FreezeEntry, 'previous'>): FreezeEntry {
  const last = history.at(-1)
  return { name: entry.name, date: entry.date, previous: last === undefined ? null : entryHash(last), agentFacing: entry.agentFacing, scoring: entry.scoring }
}

/**
 * What is wrong with a history as it was read, one sentence for each thing: an entry whose hash
 * of a group is not the hash of the files it lists, an entry that does not hold the hash of the
 * entry before it, and a name that two entries have. None when the history is as it was written.
 */
export function historyProblems(history: readonly FreezeEntry[]): string[] {
  const problems: string[] = []
  history.forEach((entry, index) => {
    const before = history[index - 1]
    for (const [group, what] of [['agentFacing', 'what an agent sees'], ['scoring', 'what scores']] as const)
      if (hashOfFiles(entry[group].files) !== entry[group].hash) problems.push(`The hash of ${what} in the entry "${entry.name}" is not the hash of the files the entry lists.`)
    if (entry.previous !== (before === undefined ? null : entryHash(before)))
      problems.push(before === undefined ? `The first entry, "${entry.name}", names an entry before it.` : `The entry "${entry.name}" does not hold the hash of the entry before it, "${before.name}": one of them was changed, or an entry was taken out or put in.`)
    if (history.findIndex((other) => other.name === entry.name) !== index) problems.push(`Two entries are named "${entry.name}".`)
  })
  return problems
}

/** What a file holds: its text, and the history the text is. `undefined` when there is no such file. */
async function historyIn(file: string): Promise<{ text: string; history: FreezeEntry[] } | undefined> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
  let history: FreezeEntry[]
  try {
    history = HistorySchema.parse(JSON.parse(text))
  } catch (error) {
    throw new Error(`${file} does not hold the history of a freeze: a list of entries, each with a name, a date, the hash of the entry before it, and the hashes of what an agent sees and of what scores.`, { cause: error })
  }
  const problems = historyProblems(history)
  if (problems.length > 0) throw new Error(`${file} is not the history of a freeze as \`pnpm evals freeze\` wrote it, so nothing is run, checked or frozen on top of it:\n${problems.map((problem) => `- ${problem}`).join('\n')}`)
  return { text, history }
}

/**
 * The history a file holds, the earliest entry first, or `undefined` when there is no such file.
 * A file that is there and does not hold a history is an error, and so is a history in which an
 * entry is not what it was written as: the hash of each group is made again from the files the
 * entry lists, and each entry has to hold the hash of the one before it. Nothing is run, checked
 * or frozen on top of a history that cannot be read or does not hold together.
 */
export async function readFreezeHistory(file: string = FREEZE_FILE): Promise<FreezeEntry[] | undefined> {
  return (await historyIn(file))?.history
}

/** The paths that are not the same file in two groups: changed, added or taken away. */
function changedFiles(before: Hashed, now: Hashed): string[] {
  return [...new Set([...Object.keys(before.files), ...Object.keys(now.files)])].filter((path) => before.files[path] !== now.files[path]).sort()
}

/** How many changed files are named before the rest are counted. */
const NAMED = 5

function named(paths: string[]): string {
  return `${paths.slice(0, NAMED).join(', ')}${paths.length > NAMED ? `, and ${paths.length - NAMED} more` : ''}`
}

/**
 * What has changed in the files since an entry froze them, one sentence for each group that is
 * not as it was, with what the change leads to. None when the files are those of the entry.
 */
export function changesSince(entry: FreezeEntry, now: Frozen): string[] {
  const changes: string[] = []
  if (now.agentFacing.hash !== entry.agentFacing.hash)
    changes.push(
      `What an agent sees is not what was frozen as "${entry.name}", the latest entry of \`evals/freeze.json\`: ${named(changedFiles(entry.agentFacing, now.agentFacing))}. A change to what an agent sees is written down in \`evals/CHANGELOG.md\`, frozen as a new entry, and followed by a new round.`,
    )
  if (now.scoring.hash !== entry.scoring.hash)
    changes.push(
      `What scores is not what was frozen as "${entry.name}", the latest entry of \`evals/freeze.json\`: ${named(changedFiles(entry.scoring, now.scoring))}. A change to what scores is written down in \`evals/CHANGELOG.md\`, frozen as a new entry, and every stored round is scored again.`,
    )
  return changes
}

export interface FreezeOptions {
  /** What the entry is called. A name that an entry has already is refused. */
  name: string
  /** ISO date, no time. */
  date: string
  /** The file of the history. `evals/freeze.json`, unless it is given. */
  file?: string
  /** The directory the frozen files are in, at the paths they have in the repository. The repository, unless it is given. */
  repository?: string
}

/**
 * Freezes the files as they are now: adds an entry to the history, and gives it. A file that is
 * not there is begun. The entries that are there are never written again: a name that is taken
 * is refused, and so is a file whose text is not the entries as they were written, since adding
 * to it would write them anew.
 */
export async function freeze(options: FreezeOptions): Promise<FreezeEntry> {
  const file = options.file ?? FREEZE_FILE
  const { text, history } = (await historyIn(file)) ?? { text: written([]), history: [] }
  if (text !== written(history)) throw new Error(`${file} is not as \`pnpm evals freeze\` wrote it, so nothing was added to it: an entry that is there is never written again.`)
  if (history.some((entry) => entry.name === options.name)) throw new Error(`There is an entry named "${options.name}" in ${file} already. An entry is never written again: give this one another name.`)
  const entry = entryAfter(history, { name: options.name, date: options.date, ...(await freezeHashes(options.repository)) })
  await writeFile(file, written([...history, entry]))
  return entry
}
