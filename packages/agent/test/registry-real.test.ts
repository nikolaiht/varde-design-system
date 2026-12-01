import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, expect, test } from 'vitest'
import { buildRegistry } from '../src/registry/build.ts'
import type { Registry, RegistryComponent } from '../src/registry/schema.ts'

// The registry of the real components: every component of `@varde/vue` with the meta file beside
// it. It is built here from the sources, as the build script builds it, so the test does not need
// `dist/`. A build that is refused fails every test with the problems it names.

const VUE_PACKAGE = fileURLToPath(new URL('../../vue', import.meta.url))

let registry: Registry

beforeAll(async () => {
  registry = await buildRegistry({
    componentsDir: join(VUE_PACKAGE, 'src/components'),
    tsconfig: join(VUE_PACKAGE, 'tsconfig.json'),
    version: '0.0.0',
  })
})

function component(name: string): RegistryComponent {
  const found = registry.components.find((candidate) => candidate.name === name)
  if (!found) throw new Error(`There is no ${name} in the registry.`)
  return found
}

/** The text of one field of a component, named as in the plan: `accessibility`, `props.value`, `events.click`. */
function fieldText(name: string, field: string): string {
  const record = component(name)
  const [kind, member] = field.split('.')
  if (kind === 'accessibility' || kind === 'composition') return record[kind].join('\n')
  if (kind === 'avoidWhen') return record.avoidWhen.map((entry) => `${entry.situation} ${entry.instead}`).join('\n')
  if (kind === 'props' || kind === 'events') return record[kind].find((entry) => entry.name === member)?.guidance ?? ''
  throw new Error(`No field ${field}.`)
}

test('the registry has the eleven components, and each agrees with its meta file', () => {
  expect(registry.components.map((entry) => entry.name)).toEqual([
    'VdAlert',
    'VdButton',
    'VdCard',
    'VdDialog',
    'VdHeading',
    'VdMeter',
    'VdRadioGroup',
    'VdStack',
    'VdSwitch',
    'VdText',
    'VdTextField',
  ])
})

test('every component says when to use it, when not to, and what to do about accessibility and composition', () => {
  for (const entry of registry.components) {
    expect(entry.useWhen.length, entry.name).toBeGreaterThanOrEqual(2)
    expect(entry.useWhen.length, entry.name).toBeLessThanOrEqual(4)
    expect(entry.avoidWhen.length, entry.name).toBeGreaterThanOrEqual(1)
    expect(entry.accessibility.length, entry.name).toBeGreaterThanOrEqual(1)
    expect(entry.composition.length, entry.name).toBeGreaterThanOrEqual(1)
    expect(entry.examples.length, entry.name).toBeGreaterThanOrEqual(1)
  }
})

// `undefined` is a value of this model: no option is chosen. It is declared, so it is kept.
test('the model of VdRadioGroup can be `undefined`, and says so', () => {
  expect(component('VdRadioGroup').models).toMatchObject([{ name: 'modelValue', type: 'string | undefined' }])
  expect(component('VdTextField').models).toMatchObject([{ name: 'modelValue', type: 'string' }])
})

test('a disabled text field is not how a value that cannot be changed is shown', () => {
  expect(component('VdTextField').useWhen.join('\n')).not.toContain('disabled')
  const entry = component('VdTextField').avoidWhen.find(({ situation }) => situation.includes('cannot change'))
  expect(entry?.instead).toContain('VdText')
  expect(entry?.instead).toContain('skipped by Tab and left out of form submission')
})

test('the value of a meter can be `undefined`, and the prop is still required', () => {
  expect(component('VdMeter').props.find((prop) => prop.name === 'value')).toMatchObject({
    type: 'number | undefined',
    required: true,
  })
})

test('`replaces` is the raw elements each component stands in for', () => {
  const replaces = Object.fromEntries(registry.components.map((entry) => [entry.name, entry.replaces]))
  expect(replaces).toEqual({
    VdAlert: [],
    VdButton: [{ element: 'button' }],
    VdCard: [],
    VdDialog: [{ element: 'dialog' }],
    VdHeading: [
      { element: 'h1' },
      { element: 'h2' },
      { element: 'h3' },
      { element: 'h4' },
      { element: 'h5' },
      { element: 'h6' },
    ],
    VdMeter: [{ element: 'meter' }],
    VdRadioGroup: [{ element: 'input', where: [{ attribute: 'type', values: ['radio'] }] }],
    VdStack: [],
    VdSwitch: [
      {
        element: 'input',
        where: [
          { attribute: 'type', values: ['checkbox'] },
          { attribute: 'role', values: ['switch'] },
        ],
      },
    ],
    VdText: [],
    VdTextField: [
      {
        element: 'input',
        where: [{ attribute: 'type', values: ['text', 'email', 'tel', 'password', 'search', 'url'], orMissing: true }],
      },
    ],
  })
})

// What the metadata must say, from what was learnt while the components were built. Each row is
// a component, the field the statement is in, and phrases only that statement has.
test.each([
  ['VdAlert', 'accessibility', ['is always rendered, and shown with `open`', 'Rendering it with `v-if` means it is not announced']],
  ['VdAlert', 'avoidWhen', ["A field's validation error", "goes in the field's `error` prop, not in an alert"]],
  ['VdCard', 'composition', ['In a card that is a link (`href`)', 'belongs in the `footer` slot, not in the body']],
  ['VdSwitch', 'events.click', ['`click` fires before `update:modelValue`', '`preventDefault()`', 'set the model after the user confirms']],
  ['VdSwitch', 'avoidWhen', ['takes effect on submit', 'is a radio group, not a switch', 'VdRadioGroup']],
  ['VdDialog', 'accessibility', ['The title of a `danger` dialog names the consequence', '"Slette hilsenen?"', 'the confirm button repeats the verb']],
  ['VdTextField', 'accessibility', ['With `type` `email` or `url`, the form sets `novalidate`', 'errors are passed through `error`']],
  ['VdTextField', 'accessibility', ['After a failed submit, move focus to the first invalid field with its exposed `focus()`']],
  ['VdRadioGroup', 'accessibility', ['After a failed submit, move focus to the first invalid field with its exposed `focus()`']],
  ['VdButton', 'avoidWhen', ['navigation is `href` on the button, not a click handler that changes the route']],
  ['VdButton', 'props.disabled', ['A disabled button stays focusable, so say why it is disabled in text near it']],
  ['VdMeter', 'props.value', ['Pass `undefined` while the value is unknown', 'Do not pass 0']],
  ['VdMeter', 'avoidWhen', ['How far a task has come', 'a native `<progress>` element with a visible `<label>`']],
  ['VdCard', 'avoidWhen', ['Cards the user picks one of', 'VdRadioGroup']],
  ['VdCard', 'composition', ['each direct child of the footer takes the clicks on its whole box']],
  ['VdRadioGroup', 'events.blur', ['Validate on submit by default']],
  ['VdMeter', 'accessibility', ['`valueText` says the value in words with units', '"212 av 300 minutter"']],
  ['VdHeading', 'accessibility', ['`level` follows the document outline and never skips a level', 'Use `size` to change how it looks']],
  ['VdStack', 'avoidWhen', ['margins on children', 'Use `gap`']],
  ['VdText', 'avoidWhen', ['text that is a heading is `VdHeading`']],
] as const)('%s says it in `%s`', (name, field, phrases) => {
  const text = fieldText(name, field)
  for (const phrase of phrases) expect(text).toContain(phrase)
})

test('nothing in the registry names the operator the examples could be taken for', () => {
  expect(JSON.stringify(registry)).not.toMatch(/telenor/i)
})

test('what to use instead is never a Varde component that does not exist', () => {
  const names = new Set(registry.components.map((entry) => entry.name))
  for (const entry of registry.components)
    for (const { instead } of entry.avoidWhen)
      for (const named of instead.match(/\bVd[A-Z][A-Za-z]*/g) ?? [])
        expect(names.has(named), `${entry.name} names ${named} in "${instead}"`).toBe(true)
})
