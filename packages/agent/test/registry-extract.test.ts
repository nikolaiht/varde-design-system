import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { createExtractor } from '../src/registry/extract.ts'

// What is read from a component itself: `good/VdSample/VdSample.vue` has a required prop, a union
// prop with a default, a prop whose JSDoc runs over two lines, two `defineModel` bindings, an
// event, two slots and an exposed function.

const FIXTURES = fileURLToPath(new URL('./fixtures/components', import.meta.url))

const extract = createExtractor(join(FIXTURES, 'tsconfig.json'))
const sample = extract(join(FIXTURES, 'good/VdSample/VdSample.vue'))

test('the component is named for its file', () => {
  expect(sample.name).toBe('VdSample')
})

test('each declared prop has its type, whether it is required, its default and its description', () => {
  expect(sample.props).toEqual([
    { name: 'label', type: 'string', required: true, description: 'The visible label of the sample.' },
    {
      name: 'tone',
      type: '"quiet" | "loud"',
      values: ['quiet', 'loud'],
      required: false,
      default: '"quiet"',
      description: 'How loud the sample is. Default: `quiet`.',
    },
    {
      name: 'count',
      type: 'number',
      required: false,
      default: '1',
      description: 'How many times the sample repeats, which is said on two lines. Default: `1`.',
    },
    { name: 'kind', type: '"only"', required: false, description: 'The one kind of sample there is.' },
  ])
})

test('only a union of two or more string literals has `values`', () => {
  expect(sample.props.filter((prop) => 'values' in prop).map((prop) => prop.name)).toEqual(['tone'])
})

test('no global attribute is listed as a prop', () => {
  const names = sample.props.map((prop) => prop.name)
  for (const attribute of ['class', 'style', 'key', 'ref', 'ref_for', 'ref_key']) expect(names).not.toContain(attribute)
  expect(names.filter((name) => name.startsWith('on'))).toEqual([])
})

test('a `v-model` binding is a model, not a prop and not an event', () => {
  expect(sample.models).toEqual([
    { name: 'modelValue', type: 'boolean', description: 'Whether the sample is open.' },
    { name: 'query', type: 'string', description: 'What the sample is filtered by.' },
    {
      name: 'choice',
      type: 'string | undefined',
      description: 'The part of the sample that is chosen, or `undefined` when none is.',
    },
  ])
  for (const model of ['modelValue', 'query', 'choice']) expect(sample.props.map((prop) => prop.name)).not.toContain(model)
  expect(sample.events.map((event) => event.name)).toEqual(['choose'])
})

// Every model can be left unbound, so `undefined` in its type says nothing unless it was written
// there: `defineModel<string | undefined>()` says that `undefined` is a value the model takes.
test('a model keeps `undefined` in its type only where it is declared with it', () => {
  const types = Object.fromEntries(sample.models.map((model) => [model.name, model.type]))
  expect(types).toEqual({ modelValue: 'boolean', query: 'string', choice: 'string | undefined' })
})

test('an event has its payload and the description written on it in `defineEmits`', () => {
  expect(sample.events).toEqual([{ name: 'choose', payload: '[id: string]', description: 'The sample was chosen.' }])
})

test('each slot has its description', () => {
  expect(sample.slots).toEqual([
    { name: 'default', description: 'What the sample shows.' },
    { name: 'footer', description: 'What follows the sample.' },
  ])
})

test('an exposed member has its type and its description', () => {
  expect(sample.exposed).toEqual([{ name: 'reset', type: '() => void', description: 'Puts the sample back as it was.' }])
})

test('a member without JSDoc has an empty description', () => {
  const bare = extract(join(FIXTURES, 'undocumented/VdSample/VdSample.vue'))
  expect(bare.props).toEqual([{ name: 'label', type: 'string', required: true, description: '' }])
  expect(bare.models).toEqual([{ name: 'modelValue', type: 'boolean', description: '' }])
  expect(bare.events).toEqual([{ name: 'choose', payload: '[id: string]', description: '' }])
  expect(bare.slots).toEqual([{ name: 'default', description: '' }])
  expect(bare.exposed).toEqual([{ name: 'reset', type: '() => void', description: '' }])
})
