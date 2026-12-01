import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { expect, test } from 'vitest'

// Every number the README of the repository gives of a round stands between two markers that say
// where it is read from:
//
//   <!-- n:<round>/scores:<path in scores.json> -->17<!-- /n -->
//   <!-- n:<round>/runs:<arm>.<what>.<median|mean> -->59<!-- /n -->   what: turns, seconds, usd, mcpCalls
//   <!-- n:<round>/runs:<arm>.count -->20<!-- /n -->
//
// This test reads each of them from the stored round and fails when the README says something
// else, so a round that is scored again cannot leave an old number standing.

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const RUNS = join(ROOT, 'evals', 'runs')
const README = await readFile(join(ROOT, 'README.md'), 'utf8')

const MARKER = /<!-- n:([^ ]*) -->([^<]*)<!-- \/n -->/g
const markers = [...README.matchAll(MARKER)].map(([, where = '', value = '']) => ({ where, value }))

interface Run { arm: string; turns: number; durationMs: number; costUsd: number; mcpCalls: number }

async function runsOf(round: string): Promise<Run[]> {
  const runs: Run[] = []
  const dir = join(RUNS, round)
  for (const file of await readdir(dir, { recursive: true })) if (file.endsWith('run.json')) runs.push(JSON.parse(await readFile(join(dir, file), 'utf8')) as Run)
  return runs
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length / 2
  return sorted.length % 2 === 1 ? sorted[Math.floor(middle)]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length

/** How a number of each kind is written: seconds and lookups whole, turns with one decimal, and USD with two. */
const WRITTEN: Record<string, { of: (run: Run) => number; digits: number }> = {
  turns: { of: (run) => run.turns, digits: 1 },
  seconds: { of: (run) => run.durationMs / 1000, digits: 0 },
  usd: { of: (run) => run.costUsd, digits: 2 },
  mcpCalls: { of: (run) => run.mcpCalls, digits: 0 },
}

async function read(where: string): Promise<string> {
  const [, round, source, path] = /^([a-z0-9-]+)\/(scores|runs):(.+)$/.exec(where) ?? []
  if (round === undefined || source === undefined || path === undefined) throw new Error(`The marker "n:${where}" does not say where its number is read from.`)
  if (source === 'scores') {
    let value: unknown = JSON.parse(await readFile(join(RUNS, round, 'scores.json'), 'utf8'))
    for (const key of path.split('.')) {
      if (typeof value !== 'object' || value === null || !(key in value)) throw new Error(`\`scores.json\` of "${round}" has nothing at "${path}".`)
      value = (value as Record<string, unknown>)[key]
    }
    if (typeof value !== 'number' || !Number.isInteger(value)) throw new Error(`"${path}" in \`scores.json\` of "${round}" is not a count. A share is written as its two counts.`)
    return String(value)
  }
  const [arm, what, how] = path.split('.')
  const runs = (await runsOf(round)).filter((run) => run.arm === arm)
  if (runs.length === 0) throw new Error(`The round "${round}" has no run of the arm "${arm}".`)
  if (what === 'count' && how === undefined) return String(runs.length)
  const written = what === undefined ? undefined : WRITTEN[what]
  if (written === undefined || (how !== 'median' && how !== 'mean')) throw new Error(`The marker "n:${where}" names nothing that is read of a run.`)
  const values = runs.map(written.of)
  return (how === 'median' ? median(values) : mean(values)).toFixed(written.digits)
}

test('the README gives the result of round 2, the round that counts, for both arms, between markers', () => {
  for (const arm of ['baseline', 'agent-layer']) for (const part of ['passed', 'total']) expect(markers.map((marker) => marker.where)).toContain(`round-2/scores:arms.${arm}.all.passedAll.${part}`)
})

test.each(markers)('the README says $value where $where is read', async ({ where, value }) => {
  expect(value).toBe(await read(where))
})

test('a count of passed runs in the README is followed by the count it is of', () => {
  // "17 of 20": the marker of a `passed` is followed by " of " and the marker of the `total` beside it.
  for (const [whole, where = ''] of README.matchAll(/<!-- n:([^ ]*\.passed) -->[^<]*<!-- \/n -->(?! of <!-- n:[^ ]*\.total -->)/g)) throw new Error(`The count at "${where}" stands without the count it is of: ${whole}`)
})

test('the README gives no share as a percentage, and no number of a round outside a marker', () => {
  expect(README).not.toMatch(/\d\s?%/)
  // Outside the markers, nothing says "<number> of <number>".
  expect(README.replace(MARKER, 'N')).not.toMatch(/\b\d+ of \d+\b/)
})

// The write-up of the feedback loop is prose, shown on the site as it is written. What it counts
// is held to the stored round here: the sentences below are made from `scores.json`, and each
// has to stand in the text.
test('the write-up of the feedback loop counts what round 2 holds', async () => {
  const text = await readFile(join(ROOT, 'docs', 'feedback-loop', 'README.md'), 'utf8')
  interface Share { passed: number; total: number }
  interface Scores { arms: Record<string, Record<string, { passedAll: Share; checks: Record<string, Share> }>>; runs: { task: string; arm: string; passedAll: boolean }[] }
  const scores = JSON.parse(await readFile(join(RUNS, 'round-2', 'scores.json'), 'utf8')) as Scores
  const { baseline, 'agent-layer': layer } = scores.arms as { baseline: Scores['arms'][string]; 'agent-layer': Scores['arms'][string] }
  const words = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
  const failed = scores.runs.filter((run) => !run.passedAll)

  expect(layer.dev!.passedAll.passed).toBe(layer.dev!.passedAll.total)
  expect(text).toContain(`in all ${layer.dev!.passedAll.total} of its runs on the development tasks`)
  expect(text).toContain(`${words[failed.length]} of the ${scores.runs.length} runs failed, all on the \`acceptance\` check`)
  for (const arm of [baseline, layer]) for (const check of ['typecheck', 'build', 'guardrails', 'a11y']) expect(arm.all!.checks[check]!.passed).toBe(arm.all!.checks[check]!.total)
  expect(text).toContain(`Both arms passed ${layer.all!.passedAll.passed} of ${layer.all!.passedAll.total} runs`)
  expect(baseline.all!.passedAll).toEqual(layer.all!.passedAll)
  expect(text).toContain(`passes \`guardrails\` in ${baseline.all!.checks.guardrails!.passed} of ${baseline.all!.checks.guardrails!.total} runs`)

  // The table: one row for each task and arm with a failing run, with how many of its runs failed.
  const rows = new Map<string, number>()
  for (const run of failed) rows.set(`${run.task}|${run.arm}`, (rows.get(`${run.task}|${run.arm}`) ?? 0) + 1)
  const table = text.split('\n').filter((line) => /^\| `/.test(line))
  expect(table).toHaveLength(rows.size)
  for (const [key, count] of rows) {
    const [task, arm] = key.split('|')
    const of = scores.runs.filter((run) => run.task === task && run.arm === arm).length
    expect(table.some((line) => line.includes(`\`${task}\``) && line.includes(`| ${arm} |`) && line.includes(`| ${count} of ${of} |`))).toBe(true)
  }
})
