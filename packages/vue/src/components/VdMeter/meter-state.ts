export type MeterTone = 'neutral' | 'warning' | 'danger'

export type MeterState =
  | { known: true; now: number; min: number; max: number; fraction: number; tone: MeterTone }
  | { known: false }

/** How far below a threshold a fraction may fall through floating point and still count as having reached it. */
const EPSILON = 1e-9

/**
 * What a meter shows for a value in a range.
 *
 * The value is unknown, `{ known: false }`, when `value` is `undefined`, when `value`, `min` or
 * `max` is not a finite number, or when `max` is not above `min`. There is then nothing to
 * measure and no range to give.
 *
 * Otherwise:
 * - `now` is the value held inside the range, from `min` to `max`.
 * - `min` and `max` are the range, as given.
 * - `fraction` is how much of the range `now` covers, from 0 to 1.
 * - `tone` is `danger` when the fraction is at or above `thresholds.danger`, else `warning` when
 *   it is at or above `thresholds.warning`, else `neutral`. The thresholds are fractions of the
 *   range.
 */
export function meterState(input: {
  value: number | undefined
  min: number
  max: number
  thresholds?: { warning?: number; danger?: number }
}): MeterState {
  const { value, min, max, thresholds } = input
  if (value === undefined || !Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return { known: false }
  }
  const now = Math.min(Math.max(value, min), max)
  const fraction = (now - min) / (max - min)
  return { known: true, now, min, max, fraction, tone: toneAt(fraction, thresholds) }
}

function toneAt(fraction: number, thresholds: { warning?: number; danger?: number } = {}): MeterTone {
  if (thresholds.danger !== undefined && fraction >= thresholds.danger - EPSILON) return 'danger'
  if (thresholds.warning !== undefined && fraction >= thresholds.warning - EPSILON) return 'warning'
  return 'neutral'
}
