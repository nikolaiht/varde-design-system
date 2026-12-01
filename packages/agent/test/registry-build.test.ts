import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, expectTypeOf, test } from 'vitest'
import type * as z from 'zod'
import type { ReplacedElement } from '../../vue/src/internal/meta.ts'
import { buildRegistry, RegistryError } from '../src/registry/build.ts'
import { REGISTRY_SCHEMA_ID, RegistrySchema } from '../src/registry/schema.ts'
import type { RegistryComponent } from '../src/registry/schema.ts'

// The merge of what is read from a component with what is written about it, and the rules that
// keep the two from drifting apart. Each directory under `fixtures/components` is a components
// directory of its own: `good` builds, and each of the others breaks one rule.

const FIXTURES = fileURLToPath(new URL('./fixtures/components', import.meta.url))

function build(fixture: string) {
  return buildRegistry({
    componentsDir: join(FIXTURES, fixture),
    tsconfig: join(FIXTURES, 'tsconfig.json'),
    version: '1.2.3',
  })
}

/** The problems a build of the fixture is refused with. */
async function problemsOf(fixture: string): Promise<string[]> {
  const error: unknown = await build(fixture).then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(RegistryError)
  return (error as RegistryError).problems
}

test('a good component builds into a registry the schema accepts', async () => {
  const registry = await build('good')
  expect(RegistrySchema.parse(registry)).toEqual(registry)
  expect(registry.$schema).toBe(REGISTRY_SCHEMA_ID)
  expect(registry.package).toEqual({ name: '@varde/vue', version: '1.2.3' })
  expect(registry.components.map((component) => component.name)).toEqual(['VdSample'])
})

test('a component has what was written about it and what was read from it', async () => {
  const [component] = (await build('good')).components
  expect(component).toMatchObject({
    name: 'VdSample',
    import: "import { VdSample } from '@varde/vue'",
    purpose: 'A sample that shows a label.',
    useWhen: ['A test needs a component.'],
    avoidWhen: [{ situation: 'A real screen needs a component.', instead: 'structural HTML with tokens' }],
    accessibility: ['Give it a label that says what it is.'],
    composition: ['It stands alone.'],
    replaces: [{ element: 'input', where: [{ attribute: 'type', values: ['text'], orMissing: true }] }, { element: 'output' }],
    models: [
      { name: 'modelValue', type: 'boolean', description: 'Whether the sample is open.' },
      { name: 'query', type: 'string', description: 'What the sample is filtered by.' },
      { name: 'choice', type: 'string | undefined', description: 'The part of the sample that is chosen, or `undefined` when none is.' },
    ],
    exposed: [{ name: 'reset', type: '() => void', description: 'Puts the sample back as it was.' }],
  })
})

test('guidance is put on the prop, the slot and the event it is written for, and on no other', async () => {
  const [component] = (await build('good')).components
  expect(component?.props.map(({ name, guidance }) => ({ name, guidance }))).toEqual([
    { name: 'label', guidance: 'Keep it to a few words.' },
    { name: 'tone', guidance: undefined },
    { name: 'count', guidance: undefined },
    { name: 'kind', guidance: undefined },
  ])
  expect(component?.slots).toEqual([
    { name: 'default', description: 'What the sample shows.' },
    { name: 'footer', description: 'What follows the sample.', guidance: 'One line of text.' },
  ])
  expect(component?.events).toEqual([
    { name: 'choose', payload: '[id: string]', description: 'The sample was chosen.', guidance: 'Fires once for each click.' },
  ])
})

test('an example has the text of its file as its source', async () => {
  const [component] = (await build('good')).components
  const source = await readFile(join(FIXTURES, 'good/VdSample/examples/basic.vue'), 'utf8')
  expect(source).toContain('<VdSample label="Eksempel" />')
  expect(component?.examples).toEqual([{ file: 'basic', title: 'Basic', shows: 'The sample with a label.', source }])
})

test('a registry is plain data: it survives being written as JSON', async () => {
  const registry = await build('good')
  expect(JSON.parse(JSON.stringify(registry))).toEqual(registry)
})

test('guidance on a prop the component does not have is a problem', async () => {
  expect(await problemsOf('unknown-prop')).toEqual([
    'VdSample: the meta file has guidance for the prop `colour`, and the component has no such prop.',
  ])
})

test('guidance on a slot or an event the component does not have is a problem', async () => {
  expect(await problemsOf('unknown-slot-and-event')).toEqual([
    'VdSample: the meta file has guidance for the slot `header`, and the component has no such slot.',
    'VdSample: the meta file has guidance for the event `close`, and the component has no such event.',
  ])
})

test('a prop, a model, an event, a slot or an exposed member without a description is a problem', async () => {
  expect(await problemsOf('undocumented')).toEqual([
    'VdSample: the prop `label` has no description. Write a JSDoc comment on it in VdSample.vue.',
    'VdSample: the model `modelValue` has no description. Write a JSDoc comment on it in VdSample.vue.',
    'VdSample: the event `choose` has no description. Write a JSDoc comment on it in VdSample.vue.',
    'VdSample: the slot `default` has no description. Write a JSDoc comment on it in VdSample.vue.',
    'VdSample: the exposed member `reset` has no description. Write a JSDoc comment on it in VdSample.vue.',
  ])
})

test('an example the meta file lists and that has no file is a problem', async () => {
  expect(await problemsOf('example-missing')).toEqual([
    'VdSample: the meta file lists the example `advanced`, and there is no examples/advanced.vue.',
  ])
})

test('an example file the meta file does not list is a problem', async () => {
  expect(await problemsOf('example-unlisted')).toEqual([
    'VdSample: examples/extra.vue is not listed under `examples` in the meta file.',
  ])
})

test('a component without a meta file is a problem', async () => {
  expect(await problemsOf('no-meta')).toEqual(['VdSample: there is no VdSample.meta.ts beside the component.'])
})

test('an empty `purpose`, `useWhen` or `accessibility` is a problem', async () => {
  expect(await problemsOf('empty-fields')).toEqual([
    'VdSample: `purpose` in the meta file is empty.',
    'VdSample: `useWhen` in the meta file is empty.',
    'VdSample: `accessibility` in the meta file is empty.',
  ])
})

test('an example the meta file lists twice is a problem', async () => {
  expect(await problemsOf('duplicate-example')).toEqual(['VdSample: the meta file lists the example `basic` more than once.'])
})

test('an entry of `useWhen`, `accessibility` or `composition` that says nothing is a problem', async () => {
  expect(await problemsOf('blank-entries')).toEqual([
    'VdSample: an entry of `useWhen` in the meta file is empty.',
    'VdSample: an entry of `accessibility` in the meta file is empty.',
    'VdSample: an entry of `composition` in the meta file is empty.',
  ])
})

test('a mistyped key in an entry of `replaces`, or in a condition of it, is a problem', async () => {
  expect(await problemsOf('mistyped-replaces')).toEqual([
    'VdSample: the meta file is not a `ComponentMeta`: replaces.0.where.0: Unrecognized key: "orMising"',
    'VdSample: the meta file is not a `ComponentMeta`: replaces.1: Unrecognized key: "when"',
  ])
})

test('a meta file that cannot be loaded is a problem, reported with the problems of the other components', async () => {
  expect(await problemsOf('unloadable-meta')).toEqual([
    'VdBroken: the meta file could not be loaded: The examples are not written yet.',
    'VdOther: there is no VdOther.meta.ts beside the component.',
  ])
})

test('a component that cannot be read is a problem, not an error of its own', async () => {
  const error: unknown = await buildRegistry({
    componentsDir: join(FIXTURES, 'good'),
    tsconfig: fileURLToPath(new URL('./fixtures/other-project/tsconfig.json', import.meta.url)),
    version: '1.2.3',
  }).then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(RegistryError)
  const { problems } = error as RegistryError
  expect(problems).toHaveLength(1)
  expect(problems[0]).toMatch(/^VdSample: could not be read: .*VdSample\.vue' is not part of the project/)
  // What was thrown is kept, so the build script can print where it was thrown from.
  const { cause } = error as RegistryError
  expect(cause).toBeInstanceOf(Error)
  expect((cause as Error).message).toMatch(/VdSample\.vue' is not part of the project/)
  expect((cause as Error).stack).toContain('extract.ts')
})

test('every problem of a build is reported, not only the first', async () => {
  const error = await build('two-problems').then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(RegistryError)
  const { problems, message } = error as RegistryError
  expect(problems).toEqual([
    'VdOther: there is no VdOther.meta.ts beside the component.',
    'VdSample: the meta file has guidance for the prop `colour`, and the component has no such prop.',
  ])
  for (const problem of problems) expect(message).toContain(problem)
})

// The shape of a replaced element is written twice: as a type for the meta files, in
// `@varde/vue`, and as a schema for the registry, here. This fails the type check when they differ.
test('the schema of a replaced element is the type the meta files are written to', () => {
  expectTypeOf<RegistryComponent['replaces'][number]>().toEqualTypeOf<ReplacedElement>()
  expectTypeOf<z.infer<typeof RegistrySchema>['components'][number]>().toEqualTypeOf<RegistryComponent>()
})
