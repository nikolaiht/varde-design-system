import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import VdHeading from '../src/components/VdHeading/VdHeading.vue'
import { takeConsoleCalls } from './console'

// The setup file fails a test that leaves a call in the record. These tests take theirs out.

test('records a warning and an error, with the level and the message', () => {
  console.warn('Kunne ikke hente fakturaer', 503)
  console.error('Betalingen feilet')
  expect(takeConsoleCalls()).toEqual([
    'console.warn: Kunne ikke hente fakturaer 503',
    'console.error: Betalingen feilet',
  ])
})

test('records a Vue warning', async () => {
  // @ts-expect-error The required `level` is left out, which is what Vue warns about.
  await render(VdHeading, { props: {}, slots: { default: 'Fakturaer' } })
  const calls = takeConsoleCalls()
  expect(calls.join('\n')).toContain('Missing required prop: "level"')
})

test('leaves the record empty once it has been taken', () => {
  console.warn('Kunne ikke hente fakturaer')
  takeConsoleCalls()
  expect(takeConsoleCalls()).toEqual([])
})
