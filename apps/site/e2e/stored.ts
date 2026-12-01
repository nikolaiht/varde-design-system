import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// What is stored of the eval rounds, read for the tests straight from the committed files and by
// nothing of the site: a test holds a page against the files, not against the site's own reading
// of them.

export const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url))
export const EVALS = join(REPOSITORY, 'evals')
export const RUNS = join(EVALS, 'runs')
export const WRITE_UP = join(REPOSITORY, 'docs', 'feedback-loop', 'README.md')

export type Arm = 'baseline' | 'agent-layer'
export const ARMS: Arm[] = ['baseline', 'agent-layer']
export const ARM_LABELS: Record<Arm, string> = { baseline: 'Packages only', 'agent-layer': 'With the agent layer' }
export const CHECKS = ['typecheck', 'build', 'guardrails', 'a11y', 'acceptance'] as const
export const CHECK_LABELS: Record<(typeof CHECKS)[number], string> = { typecheck: 'Type check', build: 'Build', guardrails: 'Guardrails', a11y: 'Accessibility (axe)', acceptance: 'Acceptance checks' }
export const STATUS_WORDS: Record<string, string> = { pass: 'Passed', fail: 'Failed', not_run: 'Not run' }

export interface StoredShare {
  passed: number
  total: number
  share: number
  low: number
  high: number
}
interface StoredRates {
  passedAll: StoredShare
  checks: Record<(typeof CHECKS)[number], StoredShare>
}
export interface StoredScores {
  arms: Record<Arm, Record<'all' | 'dev' | 'heldOut', StoredRates>>
  intervalsOverlap: Record<'all' | 'dev' | 'heldOut', boolean>
}
export interface StoredManifest {
  round: string
  date: string
  model: string
  effort?: string
  tasks: string[]
  runsPerCell: number
  superseded?: { date: string; reason: string }
}
export interface StoredRun {
  task: string
  arm: Arm
  n: number
  dir: string
  record: { outcome: string; turns: number; durationMs: number; costUsd: number }
  score?: { passedAll: boolean; checks: Record<(typeof CHECKS)[number], { status: string; findings: { where: string; what: string }[] }>; acceptance: { id: string; status: string }[] }
}

const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T

export const ROUND_NAMES = readdirSync(RUNS).filter((name) => existsSync(join(RUNS, name, 'manifest.json')))

export const manifestOf = (round: string): StoredManifest => json(join(RUNS, round, 'manifest.json'))
export const scoresOf = (round: string): StoredScores => json(join(RUNS, round, 'scores.json'))

/** Every run of a round that is stored, with its record and its score when it has one. */
export function runsOf(round: string): StoredRun[] {
  const manifest = manifestOf(round)
  const runs: StoredRun[] = []
  for (const task of manifest.tasks)
    for (const arm of ARMS)
      for (let n = 1; n <= manifest.runsPerCell; n++) {
        const dir = join(RUNS, round, task, arm, String(n))
        if (!existsSync(join(dir, 'run.json'))) continue
        runs.push({ task, arm, n, dir, record: json(join(dir, 'run.json')), ...(existsSync(join(dir, 'score.json')) ? { score: json(join(dir, 'score.json')) } : {}) })
      }
  return runs
}

/** The files a run wrote, by their path, with their text. */
export function filesOf(run: StoredRun): { path: string; source: string }[] {
  const files: { path: string; source: string }[] = []
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (entry.isDirectory()) walk(join(dir, entry.name), `${prefix}${entry.name}/`)
      else files.push({ path: `${prefix}${entry.name}`, source: readFileSync(join(dir, entry.name), 'utf8') })
    }
  }
  walk(join(run.dir, 'files'), '')
  return files
}

/** The title of a brief: its first heading. */
export const titleOf = (task: string): string => /^# (.+)$/m.exec(readFileSync(join(EVALS, 'tasks', task, 'brief.md'), 'utf8'))![1]!.trim()

/** The split of each task, as the task list of the harness says it. */
export function splitsOf(): Record<string, 'dev' | 'held-out' | 'harness'> {
  const text = readFileSync(join(EVALS, 'tasks', 'index.ts'), 'utf8')
  return Object.fromEntries([...text.matchAll(/id: '([^']+)',[^}]*split: '([^']+)'/g)].map((match) => [match[1]!, match[2] as 'dev' | 'held-out' | 'harness']))
}

/** The round the site reads its results from: the one round of the eval that is scored and not superseded. */
export const HEADLINE = ROUND_NAMES.filter((name) => {
  const manifest = manifestOf(name)
  return manifest.superseded === undefined && existsSync(join(RUNS, name, 'scores.json')) && manifest.tasks.some((task) => splitsOf()[task] !== 'harness')
}).at(-1)!

export const percent = (share: number): string => `${Math.round(share * 100)} %`
export const countOf = (share: StoredShare): string => `${share.passed} of ${share.total}`
export const intervalOf = (share: StoredShare): string => `${percent(share.low)} to ${percent(share.high)}`

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length / 2
  return Number.isInteger(middle) ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[Math.floor(middle)]!
}
export const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length
/** A number as the site writes one: with so many decimals, and none that are zero. */
export const written = (value: number, decimals: number): string => value.toFixed(decimals).replace(/\.0+$/, '')

/** Every count a share on the site may be of: the counts of the stored shares, and the runs of one task in one arm. */
export function ownCounts(): Set<number> {
  const counts = new Set<number>()
  for (const name of ROUND_NAMES) {
    const manifest = manifestOf(name)
    counts.add(manifest.runsPerCell)
    if (!existsSync(join(RUNS, name, 'scores.json'))) continue
    const scores = scoresOf(name)
    for (const arm of ARMS) for (const set of ['all', 'dev', 'heldOut'] as const) counts.add(scores.arms[arm][set].passedAll.total)
  }
  return counts
}
