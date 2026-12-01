import { expect, test } from 'vitest'
import { contrastRatio } from '../src/contrast.ts'
import { tokens } from '../src/index.ts'
import { pairings } from '../src/pairings.ts'

const byName = new Map(tokens.map(t => [t.name, t]))

for (const theme of ['light', 'dark'] as const) {
  test.each(pairings)(`${theme}: $foreground on $background is at least $min`, ({ foreground, background, min }) => {
    expect(contrastRatio(byName.get(foreground)!.value[theme], byName.get(background)!.value[theme])).toBeGreaterThanOrEqual(min)
  })
}

test('every text token is paired with at least one surface', () => {
  for (const t of tokens.filter(t => t.name.startsWith('color-text-')))
    expect(pairings.some(p => p.foreground === t.name), t.name).toBe(true)
})

test('every pairing says why it exists', () => {
  for (const p of pairings) expect(p.why.length, `${p.foreground} on ${p.background}`).toBeGreaterThan(10)
})

// The whole promise, spelled out a second time: a pair that is dropped, or a `min` that is
// lowered to make a colour pass, fails here.
test('the declared pairings are the ones the system promises, each once', () => {
  const declared = (min: number) =>
    pairings.filter(p => p.min === min).map(p => `${p.foreground} on ${p.background}`).sort()
  const on = (foregrounds: string[], backgrounds: string[]) =>
    foregrounds.flatMap(f => backgrounds.map(b => `color-${f} on color-${b}`))
  const neutral = ['surface-default', 'surface-raised', 'surface-subtle']
  const page = ['surface-default', 'surface-raised']
  const tones = ['surface-info-subtle', 'surface-success-subtle', 'surface-warning-subtle', 'surface-danger-subtle']

  expect(declared(4.5)).toEqual([
    ...on(['text-default', 'text-subtle'], neutral),
    ...on(['text-default'], ['surface-info-subtle', 'surface-success-subtle', 'surface-warning-subtle', 'surface-danger-subtle']),
    ...on(['text-action'], [...neutral, ...tones]),
    ...on(['text-on-action'], ['surface-action', 'surface-action-hover', 'surface-action-active']),
    ...on(['text-on-danger'], ['surface-danger', 'surface-danger-hover']),
    ...on(['text-danger'], [...neutral, 'surface-danger-subtle']),
    ...on(['text-success'], [...neutral, 'surface-success-subtle']),
    ...on(['text-warning'], [...neutral, 'surface-warning-subtle']),
  ].sort())

  expect(declared(3)).toEqual([
    ...on(['border-strong', 'border-focus'], neutral),
    ...on(['border-action'], [...neutral, ...tones]),
    ...on(['border-danger'], [...neutral, 'surface-danger-subtle']),
    ...on(['border-info'], ['surface-info-subtle']),
    ...on(['border-success'], ['surface-success-subtle']),
    ...on(['border-warning'], ['surface-warning-subtle']),
    ...on(['fill-neutral', 'fill-warning', 'fill-danger'], ['fill-track']),
    ...on(['surface-action', 'surface-danger'], page),
  ].sort())

  expect(pairings).toHaveLength(61)
})
