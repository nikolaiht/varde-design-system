import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Rates, Scores, Share } from '../../../evals/src/scorer/aggregate.ts'
import type { CheckId, CheckResult, CheckStatus, RunScore } from '../../../evals/src/scorer/types.ts'
import type { Effort, Limits, Manifest, Outcome, RunRecord } from '../../../evals/src/store.ts'
import type { Task } from '../../../evals/src/tasks.ts'
import { ARM_IDS, statOf } from '../utils/evalText.ts'

// The eval rounds, as the site shows them. Everything here is read from what is stored and
// committed under `evals/runs`: the manifest of each round, its `scores.json`, and the record,
// the score and the files of each run. It is read when the site is generated, in Node, and never
// in a browser. A share, its counts and its interval are passed on as `scores.json` holds them:
// nothing that is stored is worked out again. What is worked out here is what no stored file
// holds: the mean and the median of the turns, the time and the cost of the runs of an arm.
//
// The files of the harness are read through the harness's own readers (`evals/src/store.ts`), so
// a stored file that is not what the harness wrote stops the build of the site.

export type ArmId = 'baseline' | 'agent-layer'
export type SetId = 'all' | 'dev' | 'heldOut'
export type { CheckId, CheckResult, CheckStatus, Effort, Limits, Outcome, Rates, Share }

/** The mean and the median of a number over `n` runs. With no run, there is no number. */
export interface Stat {
  n: number
  mean: number | null
  median: number | null
}

/** How the runs of an arm went as work, and not as screens: reported beside the shares, and part of none. */
export interface Work {
  turns: Stat
  seconds: Stat
  usd: Stat
  mcpCalls: Stat
  skillCalls: Stat
}

export interface TaskInfo {
  id: string
  /** The title of the brief: its first heading, in Norwegian. */
  title: string
  split: Task['split']
  scenarios: { id: string; description: string }[]
  acceptance: { id: string; scenario: string; description: string }[]
}

/** One run of one task in one arm, as it is stored. */
export interface RunView {
  round: string
  task: string
  split: Task['split']
  arm: ArmId
  n: number
  /** Whether anything is stored of the run. A round that stopped at its budget has runs that never started. */
  stored: boolean
  outcome?: Outcome
  turns?: number
  durationMs?: number
  costUsd?: number
  mcpCalls?: number
  skillCalls?: number
  /** The score of the run, when it was scored: the five checks with what each found, and each acceptance check with what it asks. */
  score?: {
    passedAll: boolean
    checks: Record<CheckId, CheckResult>
    acceptance: { id: string; status: CheckStatus; description: string }[]
  }
  /** The files the agent wrote, by their path, in order. Not in a summary. */
  files?: { path: string; source: string }[]
  /** Where the rendered screen of the run is, as a path of the site, when it was rendered for this copy of the site. */
  frame?: string
  /** Why the run has no screen to show, when it has none. */
  noFrame?: string
}

export interface RoundView {
  name: string
  date: string
  model: string
  effort?: Effort
  limits: Limits
  runsPerCell: number
  tasks: string[]
  /** That the round was set aside, when and why. A superseded round is in no headline. */
  superseded?: { date: string; reason: string }
  /** Whether the round is a trial of the harness, on the task the harness is tried on, and no round of the eval. */
  harness: boolean
  /** The numbers of the round as `scores.json` holds them. Not there for a round that was never scored whole. */
  scores?: Pick<Scores, 'arms' | 'intervalsOverlap' | 'excluded'>
  work: Record<ArmId, Work>
  /** Every run the manifest says the round has, by task, then arm, then number. Without the files of each. */
  runs: RunView[]
}

export interface RoundsData {
  /** Every stored round, by name. */
  rounds: RoundView[]
  /** Every task a stored round has, in the order of the task list. */
  tasks: TaskInfo[]
}

export interface Places {
  /** The directory of the eval harness: `evals` of the repository. */
  evals: string
  /** The directory the rounds are stored in, when it is not `runs` of the harness. */
  runs?: string
  /** The directory the screens of the rounds are rendered into: `public/runs` of the site. */
  rendered: string
}

/** The file `render` leaves in the directory of a rendered run, with the page of the task in it. */
const RENDERED = 'render.json'

type Store = typeof import('../../../evals/src/store.ts')
type Tasks = typeof import('../../../evals/src/tasks.ts')

/** A module of the harness, loaded by Node as the harness loads it, and not made part of the site's bundle. */
const load = <T>(file: string): Promise<T> => import(/* @vite-ignore */ pathToFileURL(file).href) as Promise<T>

async function textOf(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Every file under a directory with its text, by its path with forward slashes, in order. */
async function filesIn(dir: string, prefix = ''): Promise<{ path: string; source: string }[]> {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  const files: { path: string; source: string }[] = []
  for (const entry of entries.sort((a, b) => inOrder(a.name, b.name))) {
    if (entry.isDirectory()) files.push(...(await filesIn(join(dir, entry.name), `${prefix}${entry.name}/`)))
    else files.push({ path: `${prefix}${entry.name}`, source: await readFile(join(dir, entry.name), 'utf8') })
  }
  return files
}

/** Why a run has no screen to show, from what is stored of it. */
function whyNoFrame(run: Pick<RunView, 'stored' | 'outcome' | 'score'>, superseded = false): string {
  if (!run.stored) return 'The run was never started: nothing is stored of it.'
  if (run.outcome === 'refused') return 'The model declined the task, so there is no screen.'
  if (run.outcome === 'infra_error') return 'The harness or the API failed in this run, so it left no screen and is in no share.'
  if (run.score === undefined) return 'The run was not scored, so it is not known whether it builds, and its screen is not shown.'
  const { build } = run.score.checks
  if (build.status === 'fail') return 'The run did not build, so there is no screen to show.'
  if (build.status === 'not_run') return 'The run did not write its page, so there is no screen to show.'
  if (superseded) return 'The round of this run is superseded and in no result, so its screen is not shown. Its source is below.'
  return 'The screen of this run was not rendered for this copy of the site. `pnpm evals render --round <round>` renders it.'
}

/**
 * Reads every stored round. With `filesOf`, the files of the runs of that task are read too:
 * what a page of one task shows, and too much for a page of them all.
 */
export async function loadRounds(places: Places, filesOf?: string): Promise<RoundsData> {
  const store = await load<Store>(join(places.evals, 'src', 'store.ts'))
  const { loadTask } = await load<Tasks>(join(places.evals, 'src', 'tasks.ts'))
  const runsDir = places.runs ?? join(places.evals, 'runs')

  const loaded = new Map<string, TaskInfo>()
  const taskOf = async (id: string): Promise<TaskInfo> => {
    const known = loaded.get(id)
    if (known !== undefined) return known
    const task = await loadTask(id)
    const brief = await textOf(join(places.evals, 'tasks', id, 'brief.md'))
    const info: TaskInfo = {
      id,
      title: /^# (.+)$/m.exec(brief ?? '')?.[1]?.trim() ?? task.title,
      split: task.split,
      scenarios: task.scenarios.map(({ id: scenario, description }) => ({ id: scenario, description })),
      acceptance: task.acceptance.map(({ id: check, scenario, description }) => ({ id: check, scenario, description })),
    }
    loaded.set(id, info)
    return info
  }

  const names = (await readdir(runsDir, { withFileTypes: true }).catch(() => [])).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort(inOrder)
  const rounds: RoundView[] = []

  for (const name of names) {
    const dir = join(runsDir, name)
    const manifestText = await textOf(join(dir, store.STORED.manifest))
    if (manifestText === undefined) continue
    const manifest: Manifest = store.parseManifest(manifestText)

    const scoresText = await textOf(join(dir, store.STORED.scores))
    const stored = scoresText === undefined ? undefined : (JSON.parse(scoresText) as Scores)

    const runs: RunView[] = []
    for (const taskId of manifest.tasks) {
      const task = await taskOf(taskId)
      for (const arm of ARM_IDS) {
        for (let n = 1; n <= manifest.runsPerCell; n++) {
          const at = join(dir, store.runDir('', taskId, arm, n))
          const recordText = await textOf(join(at, store.STORED.run))
          const run: RunView = { round: manifest.round, task: taskId, split: task.split, arm, n, stored: recordText !== undefined }
          if (recordText !== undefined) {
            const record: RunRecord = store.parseRunRecord(recordText)
            Object.assign(run, { outcome: record.outcome, turns: record.turns, durationMs: record.durationMs, costUsd: record.costUsd, mcpCalls: record.mcpCalls, skillCalls: record.skillCalls })
            const scoreText = await textOf(join(at, store.STORED.score))
            if (scoreText !== undefined) {
              const score: RunScore = store.parseRunScore(scoreText)
              const asks = new Map(task.acceptance.map((check) => [check.id, check.description]))
              run.score = { passedAll: score.passedAll, checks: score.checks, acceptance: score.acceptance.map(({ id, status }) => ({ id, status, description: asks.get(id) ?? id })) }
            }
            if (filesOf === taskId) run.files = await filesIn(join(at, store.STORED.files))
          }
          const renderedText = await textOf(join(places.rendered, manifest.round, taskId, arm, String(n), RENDERED))
          const built = run.score?.checks.build.status === 'pass' && (run.outcome === 'completed' || run.outcome === 'capped')
          // A superseded round is in no result, and `render --all` leaves it out: its runs have no frame, also when an earlier render is still on disk.
          if (renderedText !== undefined && built && manifest.superseded === undefined) run.frame = `/runs/${manifest.round}/${taskId}/${arm}/${n}/${(JSON.parse(renderedText) as { page: string }).page}`
          else run.noFrame = whyNoFrame(run, manifest.superseded !== undefined)
          runs.push(run)
        }
      }
    }

    // The runs that say something of the agent: every stored run but the ones the harness failed.
    const of = (arm: ArmId, read: (run: RunView) => number | undefined): Stat =>
      statOf(runs.filter((run) => run.arm === arm && run.stored && run.outcome !== 'infra_error').flatMap((run) => read(run) ?? []))
    const workOf = (arm: ArmId): Work => ({
      turns: of(arm, (run) => run.turns),
      seconds: of(arm, (run) => (run.durationMs === undefined ? undefined : run.durationMs / 1000)),
      usd: of(arm, (run) => run.costUsd),
      mcpCalls: of(arm, (run) => run.mcpCalls),
      skillCalls: of(arm, (run) => run.skillCalls),
    })

    rounds.push({
      name: manifest.round,
      date: manifest.date,
      model: manifest.model,
      ...(manifest.effort === undefined ? {} : { effort: manifest.effort }),
      limits: manifest.limits,
      runsPerCell: manifest.runsPerCell,
      tasks: manifest.tasks,
      ...(manifest.superseded === undefined ? {} : { superseded: manifest.superseded }),
      harness: (await Promise.all(manifest.tasks.map(taskOf))).every((task) => task.split === 'harness'),
      ...(stored === undefined ? {} : { scores: { arms: stored.arms, intervalsOverlap: stored.intervalsOverlap, excluded: stored.excluded } }),
      work: { baseline: workOf('baseline'), 'agent-layer': workOf('agent-layer') },
      runs,
    })
  }

  // In the order of the task list of the harness, which is the order a round runs them in.
  const { TASK_IDS } = await load<Tasks>(join(places.evals, 'src', 'tasks.ts'))
  const tasks = [...loaded.values()].sort((a, b) => TASK_IDS.indexOf(a.id) - TASK_IDS.indexOf(b.id))
  return { rounds, tasks }
}

/** A text file that may not be there: the write-up of the feedback loop is written beside the eval, and the site is built with or without it. */
export function loadText(file: string): Promise<string | undefined> {
  return textOf(file)
}
