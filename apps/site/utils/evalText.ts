import type { ArmId, CheckId, CheckStatus, Outcome, RoundView, RunView, SetId, Share, Stat } from '../data/rounds.ts'

// What the pages say of a round, in words, made from what `data/rounds.ts` read. Every sentence
// with a number in it is put together here from the stored numbers, so no page has a number
// typed into it, and a round with other numbers gets other sentences. Nothing here reads a file:
// it runs where the page is generated and in the browser alike.

export const ARM_IDS: ArmId[] = ['baseline', 'agent-layer']
export const SET_IDS: SetId[] = ['all', 'dev', 'heldOut']
export const CHECK_IDS: CheckId[] = ['typecheck', 'build', 'guardrails', 'a11y', 'acceptance']

export const ARM_LABELS: Record<ArmId, string> = { baseline: 'Packages only', 'agent-layer': 'With the agent layer' }
export const SET_LABELS: Record<SetId, string> = { all: 'All tasks', dev: 'Development tasks', heldOut: 'Held-out tasks' }
export const SPLIT_LABELS: Record<RunView['split'], string> = { dev: 'Development', 'held-out': 'Held out', harness: 'Harness trial' }
export const CHECK_LABELS: Record<CheckId, string> = {
  typecheck: 'Type check',
  build: 'Build',
  guardrails: 'Guardrails',
  a11y: 'Accessibility (axe)',
  acceptance: 'Acceptance checks',
}
export const STATUS_WORDS: Record<CheckStatus, string> = { pass: 'Passed', fail: 'Failed', not_run: 'Not run' }
export const OUTCOME_WORDS: Record<Outcome, string> = {
  completed: 'Completed',
  capped: 'Stopped at a limit',
  refused: 'Declined by the model',
  infra_error: 'Failed in the harness',
}

const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** The mean and the median of some numbers, with how many there are. */
export function statOf(values: readonly number[]): Stat {
  if (values.length === 0) return { n: 0, mean: null, median: null }
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length / 2
  const median = Number.isInteger(middle) ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[Math.floor(middle)]!
  return { n: sorted.length, mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length, median }
}

/**
 * The round the headline is read from: the latest round of the eval that is scored and not
 * superseded. A trial of the harness is never it. `undefined` when no such round is stored.
 */
export function headlineRound(rounds: readonly RoundView[]): RoundView | undefined {
  return rounds
    .filter((round) => !round.harness && round.superseded === undefined && round.scores !== undefined)
    .sort((a, b) => inOrder(a.date, b.date) || inOrder(a.name, b.name))
    .at(-1)
}

/** A round as it is named in a sentence: `round-1` is "round 1". */
export function roundLabel(name: string): string {
  return name.replaceAll('-', ' ')
}

/** A share as a whole percentage. */
export function percent(share: number): string {
  return `${Math.round(share * 100)} %`
}

/** A share by its counts: "17 of 20". The second number is always the share's own count of runs. */
export function countOf(share: Pick<Share, 'passed' | 'total'>): string {
  return `${share.passed} of ${share.total}`
}

/** The 95 % interval of a share: "64 % to 95 %". */
export function intervalOf(share: Pick<Share, 'low' | 'high'>): string {
  return `${percent(share.low)} to ${percent(share.high)}`
}

/** A share in one line, as a cell of a table holds it. */
export function shareLine(share: Share): string {
  return share.total === 0 ? 'No run was counted' : `${countOf(share)} (${percent(share.share)}), interval ${intervalOf(share)}`
}

/** A number with as many decimals as it is read with: a count of turns has one at most, an amount two. */
export function numberOf(value: number | null, decimals: number): string {
  if (value === null) return 'none'
  return value.toFixed(decimals).replace(/\.0+$/, '')
}

/** A mean and a median in one line, with how many runs they are of. */
export function statLine(stat: Stat, decimals: number): string {
  return stat.n === 0 ? 'No run' : `mean ${numberOf(stat.mean, decimals)}, median ${numberOf(stat.median, decimals)} (n = ${stat.n})`
}

/** Whether the intervals of the two arms share a point, in a sentence, for one set of tasks. */
export function overlapSentence(round: RoundView, set: SetId = 'all'): string {
  if (round.scores === undefined) return ''
  const of = (arm: ArmId) => round.scores!.arms[arm][set].passedAll
  const intervals = `${intervalOf(of('agent-layer'))} with the agent layer and ${intervalOf(of('baseline'))} without it`
  if (round.scores.intervalsOverlap[set]) return `The 95 % intervals of the two arms overlap (${intervals}), so this round shows no difference in how often a screen is correct.`
  const ahead = of('agent-layer').share > of('baseline').share ? 'with the agent layer' : 'without the agent layer'
  return `The 95 % intervals of the two arms do not overlap (${intervals}): in this round a screen was correct more often ${ahead}.`
}

/** How one median stands to another, as a word before what is counted: "fewer", "more" or "as many". */
function compared(a: number | null, b: number | null, words: [less: string, more: string, same: string]): string {
  if (a === null || b === null) return words[2]
  return a < b ? words[0] : a > b ? words[1] : words[2]
}

/** What a round shows of how the work went: the turns and the time of a run in each arm, each with its count of runs. */
export function workSentence(round: RoundView): string {
  const withLayer = round.work['agent-layer']
  const without = round.work.baseline
  if (withLayer.turns.n === 0 || without.turns.n === 0) return ''
  const turns = compared(withLayer.turns.median, without.turns.median, ['fewer turns', 'more turns', 'as many turns'])
  const time = compared(withLayer.seconds.median, without.seconds.median, ['less time', 'more time', 'as much time'])
  const of = (work: RoundView['work'][ArmId]) => `a median of ${numberOf(work.turns.median, 1)} turns and ${numberOf(work.seconds.median, 0)} seconds (n = ${work.turns.n})`
  return `A run with the agent layer took ${turns} and ${time} than a run without it: ${of(withLayer)}, against ${of(without)}.`
}

/**
 * The headline of a round, in sentences. The first holds both things a round measures of a run,
 * side by side: how long it took in each arm, and how many runs of each arm passed every check,
 * each count with its own number of runs. The second says whether the counts are a difference.
 * The third says what the time is: recorded for every run, and no outcome named beforehand.
 */
export function headlineSentences(round: RoundView): string[] {
  if (round.scores === undefined) return []
  const withLayer = round.scores.arms['agent-layer'].all.passedAll
  const without = round.scores.arms.baseline.all.passedAll
  const seconds = { withLayer: round.work['agent-layer'].seconds.median, without: round.work.baseline.seconds.median }
  const work = workSentence(round)
  if (work === '' || seconds.withLayer === null || seconds.without === null)
    return [`In ${roundLabel(round.name)}, an agent that had the agent layer built a screen that passed every check in ${countOf(withLayer)} runs, and an agent that had only the packages in ${countOf(without)} runs.`, overlapSentence(round)]

  const asOften = withLayer.passed === without.passed && withLayer.total === without.total
  const passed = asOften
    ? `passed every check as often: ${countOf(withLayer)} runs with the agent layer and ${countOf(without)} runs without it`
    : `passed every check in ${countOf(withLayer)} runs, against ${countOf(without)} runs without it`
  const lead = `In ${roundLabel(round.name)}, a run with the agent layer took a median of ${numberOf(seconds.withLayer, 0)} seconds against ${numberOf(seconds.without, 0)} seconds without it, and ${passed}.`
  return [lead, overlapSentence(round), `How long a run took was recorded for every run, and was not an outcome named before the round. ${work}`]
}

/** The runs of a round that did not pass every check, among the ones that were scored or declined. */
export function failedRuns(round: RoundView): RunView[] {
  return round.runs.filter((run) => run.stored && run.outcome !== 'infra_error' && run.score?.passedAll !== true)
}

/** How many of some runs passed every check, of the ones that are counted: every stored run but those the harness failed. */
export function passedOf(runs: readonly RunView[]): { passed: number; total: number } {
  const counted = runs.filter((run) => run.stored && run.outcome !== 'infra_error')
  return { passed: counted.filter((run) => run.score?.passedAll === true).length, total: counted.length }
}
