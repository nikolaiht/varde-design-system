import { expect, test } from 'vitest'
import { contrastRatio } from '../src/contrast.ts'

test('known ratios', () => {
  expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1)
  expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  expect(contrastRatio('#ffffff', '#ffffff')).toBe(1)
})

test('the order of the two colours does not matter', () => {
  expect(contrastRatio('#ffffff', '#1f5a3b')).toBe(contrastRatio('#1f5a3b', '#ffffff'))
})

test('short and upper-case hex colours are read like the long lower-case form', () => {
  expect(contrastRatio('#FFF', '#000')).toBe(contrastRatio('#ffffff', '#000000'))
  expect(contrastRatio('#1F5A3B', '#fff')).toBe(contrastRatio('#1f5a3b', '#ffffff'))
})

test('a colour that is not an opaque hex colour is refused', () => {
  // A translucent colour has no contrast ratio until it is drawn on something.
  expect(() => contrastRatio('rgba(22, 21, 17, 0.6)', '#ffffff')).toThrow('rgba(22, 21, 17, 0.6)')
  expect(() => contrastRatio('#ffffff', '#16151199')).toThrow('#16151199')
  expect(() => contrastRatio('#ffffff', 'white')).toThrow('white')
})
