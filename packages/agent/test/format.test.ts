import { expect, test } from 'vitest'
import type { CheckResult, Finding } from '../src/guardrails/check.ts'
import { formatJson, formatText } from '../src/guardrails/format.ts'

// The two ways a result is written out: as text for a person or an agent to read, and as JSON.

const button: Finding = {
  file: 'pages/faktura.vue',
  line: 12,
  column: 5,
  endLine: 12,
  endColumn: 13,
  rule: 'no-raw-element',
  found: 'Raw `<button>` element.',
  why: 'Varde has a component for this, which carries the styling and the states.',
  instead: '`VdButton` from `@varde/vue`.',
  more: 'MCP tool `get_component` with name "VdButton", or `npx varde component VdButton`.',
}

const size: Finding = {
  file: 'pages/faktura.vue',
  line: 30,
  column: 12,
  endLine: 30,
  endColumn: 15,
  rule: 'no-hardcoded-size',
  found: 'Hard-coded size `4px` in `padding`.',
  why: 'A size written out by hand does not follow the scale.',
  instead: '`var(--vd-space-xs)` (4px) or `var(--vd-space-2xs)` (2px).',
  more: 'MCP tool `search_tokens`, or `npx varde tokens <words>`.',
}

test('the text has a block for each finding and a last line that counts them', () => {
  expect(formatText({ findings: [button, size], filesChecked: 3 })).toBe(
    [
      'pages/faktura.vue:12:5  no-raw-element',
      '  Raw `<button>` element.',
      '  Why: Varde has a component for this, which carries the styling and the states.',
      '  Use instead: `VdButton` from `@varde/vue`.',
      '  Read more: MCP tool `get_component` with name "VdButton", or `npx varde component VdButton`.',
      '',
      'pages/faktura.vue:30:12  no-hardcoded-size',
      '  Hard-coded size `4px` in `padding`.',
      '  Why: A size written out by hand does not follow the scale.',
      '  Use instead: `var(--vd-space-xs)` (4px) or `var(--vd-space-2xs)` (2px).',
      '  Read more: MCP tool `search_tokens`, or `npx varde tokens <words>`.',
      '',
      '2 findings in 1 of 3 files.',
    ].join('\n'),
  )
})

test('the last line counts the files that have a finding, not the findings', () => {
  const elsewhere = { ...size, file: 'pages/index.vue' }
  expect(formatText({ findings: [button, size, elsewhere], filesChecked: 12 }).split('\n').at(-1)).toBe(
    '3 findings in 2 of 12 files.',
  )
})

test('one finding and one file are written in the singular', () => {
  expect(formatText({ findings: [button], filesChecked: 1 }).split('\n').at(-1)).toBe('1 finding in 1 of 1 file.')
  expect(formatText({ findings: [button], filesChecked: 3 }).split('\n').at(-1)).toBe('1 finding in 1 of 3 files.')
})

test('with no finding the text is one line', () => {
  expect(formatText({ findings: [], filesChecked: 3 })).toBe('No findings in 3 files.')
  expect(formatText({ findings: [], filesChecked: 1 })).toBe('No findings in 1 file.')
})

test('when no file was checked the text says so, and not that nothing was found', () => {
  expect(formatText({ findings: [], filesChecked: 0 })).toBe('No .vue files to check.')
})

test('the warning is not part of the text: it is not about a file', () => {
  const warning = 'This registry describes @varde/vue 1.0.0 and 2.0.0 is installed in /app, so a component may differ.'
  expect(formatText({ findings: [], filesChecked: 3, warning })).toBe('No findings in 3 files.')
})

test('the JSON parses back to the result', () => {
  const result: CheckResult = { findings: [button, size], filesChecked: 3 }
  expect(JSON.parse(formatJson(result))).toEqual(result)
  expect(Object.keys(JSON.parse(formatJson(result)) as object)).toEqual(['findings', 'filesChecked'])
  const warned: CheckResult = { ...result, warning: 'Another version is installed.' }
  expect(JSON.parse(formatJson(warned))).toEqual(warned)
})
