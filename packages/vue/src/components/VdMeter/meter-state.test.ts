import { expect, test } from 'vitest'
import { meterState } from './meter-state'

test.each([
  [{ value: 5, min: 0, max: 10 }, { now: 5, fraction: 0.5, tone: 'neutral' }],
  [{ value: 12, min: 0, max: 10 }, { now: 10, fraction: 1, tone: 'neutral' }],
  [{ value: -3, min: 0, max: 10 }, { now: 0, fraction: 0, tone: 'neutral' }],
  [{ value: 8, min: 0, max: 10, thresholds: { warning: 0.8, danger: 1 } }, { now: 8, fraction: 0.8, tone: 'warning' }],
  [{ value: 10, min: 0, max: 10, thresholds: { warning: 0.8, danger: 1 } }, { now: 10, fraction: 1, tone: 'danger' }],
  [{ value: 7.9, min: 0, max: 10, thresholds: { warning: 0.8 } }, { now: 7.9, fraction: 0.79, tone: 'neutral' }],
  // 2.4 / 3 is 0.7999999999999999 in floating point, and it is still at the threshold.
  [{ value: 2.4, min: 0, max: 3, thresholds: { warning: 0.8 } }, { now: 2.4, fraction: 0.8, tone: 'warning' }],
])('meterState(%o) is known', (input, expected) => {
  const got = meterState(input)
  if (!got.known) throw new Error('expected a known value')
  expect(got.now).toBe(expected.now)
  expect(got.fraction).toBeCloseTo(expected.fraction)
  expect(got.tone).toBe(expected.tone)
  expect([got.min, got.max]).toEqual([input.min, input.max])
})

test.each([
  [{ value: undefined, min: 0, max: 10 }],
  [{ value: undefined, min: 0, max: 10, thresholds: { warning: 0 } }],
  [{ value: NaN, min: 0, max: 10 }],
  [{ value: Infinity, min: 0, max: 10 }],
  [{ value: 5, min: NaN, max: 10 }],
  [{ value: 5, min: 0, max: Infinity }],
  [{ value: 5, min: 10, max: 10 }],
  [{ value: 7, min: 10, max: 5 }],
])('meterState(%o) is unknown', (input) => {
  expect(meterState(input)).toEqual({ known: false })
})
