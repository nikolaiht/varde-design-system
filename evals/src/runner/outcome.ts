import { anotherModelAnswered, anotherModelWorked } from '../store.ts'
import type { Outcome } from '../store.ts'

// How a run ended, as one of four names. `completed` and `capped` runs are scored on what they
// left. A `refused` run counts as one that passed nothing. An `infra_error` is not the agent's
// doing: the run is made again, and left out of the rates if it keeps failing.

/** The model a message has when Claude Code wrote it itself, as it does to report an error of the API. No model answered. */
export const SYNTHETIC_MODEL = '<synthetic>'

export interface Ended {
  /** What the result message of the run said, when there was one. */
  result?: { subtype: string; is_error: boolean; stop_reason: string | null }
  /** Whether `query` threw. */
  threw: boolean
  /** Whether the run was aborted because its time ran out. */
  timedOut: boolean
  /** Whether the session was told to end and did not: the harness stopped waiting for it. */
  didNotEnd: boolean
  modelRequested: string
  /** Every model an assistant message of the run came from. */
  modelsReported: readonly string[]
  /** Every model that did work in the run: an assistant message of it used a tool. */
  modelsThatWorked: readonly string[]
  /** How many answers the run got from a model. Each is one finished turn of the model. */
  modelTurns: number
  /** Whether the last thing a model did in the run was to decline, with no model asked in its place afterwards. */
  endedInRefusal: boolean
  /** Whether the session was not one of its arm: it lacked what the arm is to have, or had what it is not to have. */
  armMismatch: boolean
}

/** The results a run ends in when a limit was reached: the turns, and the cost. */
const CAPPED = ['error_max_turns', 'error_max_budget_usd']

export function outcomeOf(run: Ended): Outcome {
  // A session that was not one of its arm says nothing of the arm, whatever it did.
  if (run.armMismatch) return 'infra_error'
  // A session that did not end when it was told to is one the harness lost hold of.
  if (run.didNotEnd) return 'infra_error'
  // A run that another model did work in is not a run of the eval, however it ended: also when it ended in a refusal.
  if (anotherModelWorked(run)) return 'infra_error'
  // A run that ended in a refusal is a refusal, whichever model wrote it, when no other model did work in it.
  if (run.result?.stop_reason === 'refusal' || run.endedInRefusal) return 'refused'
  // A run that another model answered in, without it ending in a refusal, is not a run of the eval either.
  if (anotherModelAnswered(run)) return 'infra_error'
  // The abort is the harness's own, so what `query` did when it was aborted is not a failure. But
  // a run that ran out of time before the model had answered once did not run out of it working:
  // it waited, for the API or for a limit on requests, and that is not the agent's doing.
  if (run.timedOut) return run.modelTurns > 0 ? 'capped' : 'infra_error'
  if (run.threw || run.result === undefined) return 'infra_error'
  if (CAPPED.includes(run.result.subtype)) return 'capped'
  return run.result.subtype === 'success' && !run.result.is_error ? 'completed' : 'infra_error'
}
