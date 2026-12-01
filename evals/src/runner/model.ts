import type { Effort } from '../store.ts'

// The model every run of the eval is made with, and how hard it is asked to think. Two constants,
// read by every command that starts a session or checks a round: a change to either is a change
// to what a round is a round of.

/** The id the model is asked for by. An answer is from it when it reports this id, or this id followed by a hyphen and a date of eight digits. */
export const MODEL = 'claude-opus-5-5'

/** The effort every session is started with, the same in both arms: the `effort` option of the SDK. */
export const EFFORT: Effort = 'medium'
