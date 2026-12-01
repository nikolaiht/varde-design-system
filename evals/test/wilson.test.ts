import { expect, test } from 'vitest'
import { wilson } from '../src/scorer/index.ts'

// The Wilson score interval at 95 %, against the formula worked out here step by step:
//
//   centre = (p + z²/2n) / (1 + z²/n)
//   half   = z · √(p(1 − p)/n + z²/4n²) / (1 + z²/n)
//
// with z = 1.96, so z² = 3.8416.

const Z2 = 3.8416

test('none of thirty', () => {
  // p = 0: centre = (z²/60) / (1 + z²/30), and half is the same, since √(z²/3600) = z/60.
  const centre = Z2 / 60 / (1 + Z2 / 30)
  const { low, high } = wilson(0, 30)
  expect(low).toBeCloseTo(0, 4)
  expect(high).toBeCloseTo(2 * centre, 4)
  expect(high).toBeCloseTo(0.1135, 4)
})

test('thirty of thirty', () => {
  // p = 1: the mirror image of none of thirty.
  const { low, high } = wilson(30, 30)
  expect(low).toBeCloseTo(1 - 0.1135, 4)
  expect(high).toBeCloseTo(1, 4)
})

test('fifteen of thirty', () => {
  // p = 0.5: centre = (0.5 + z²/60) / (1 + z²/30) = 0.5, and
  // half = 1.96 · √(0.25/30 + 3.8416/3600) / (1 + 3.8416/30).
  const half = (1.96 * Math.sqrt(0.25 / 30 + Z2 / 3600)) / (1 + Z2 / 30)
  const { low, high } = wilson(15, 30)
  expect(low).toBeCloseTo(0.5 - half, 4)
  expect(high).toBeCloseTo(0.5 + half, 4)
  expect(low).toBeCloseTo(0.3315, 4)
  expect(high).toBeCloseTo(0.6685, 4)
})

test('none of none says nothing: the whole of 0 to 1', () => {
  expect(wilson(0, 0)).toEqual({ low: 0, high: 1 })
})

test('the interval stays within 0 and 1', () => {
  for (const [passed, total] of [[0, 1], [1, 1], [0, 30], [30, 30], [1, 2]] as const) {
    const { low, high } = wilson(passed, total)
    expect(low).toBeGreaterThanOrEqual(0)
    expect(high).toBeLessThanOrEqual(1)
    expect(low).toBeLessThan(high)
  }
})
