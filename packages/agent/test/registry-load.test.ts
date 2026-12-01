import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { loadRegistry, versionMismatch } from '../src/registry/load.ts'
import { REGISTRY_SCHEMA_ID } from '../src/registry/schema.ts'
import type { Registry } from '../src/registry/schema.ts'

// Reading a built registry, and telling when it describes another version of the components than
// the one an application has installed. Nothing here needs the package to have been built: the
// registry is written to a temporary directory, and so is the installed `@varde/vue`.

const registry: Registry = {
  $schema: REGISTRY_SCHEMA_ID,
  package: { name: '@varde/vue', version: '1.2.3' },
  components: [
    {
      name: 'VdSample',
      import: "import { VdSample } from '@varde/vue'",
      purpose: 'A sample that shows a label.',
      useWhen: ['A test needs a component.'],
      avoidWhen: [],
      accessibility: ['Give it a label that says what it is.'],
      composition: [],
      replaces: [{ element: 'output' }],
      props: [{ name: 'label', type: 'string', required: true, description: 'The visible label of the sample.' }],
      models: [],
      events: [],
      slots: [],
      exposed: [],
      examples: [],
    },
  ],
}

let directory: string

/** A directory with `@varde/vue` installed in it at the given version. */
async function applicationWith(version: string): Promise<string> {
  const application = await mkdtemp(join(directory, 'application-'))
  const installed = join(application, 'node_modules/@varde/vue')
  await mkdir(installed, { recursive: true })
  await writeFile(join(installed, 'package.json'), JSON.stringify({ name: '@varde/vue', version }))
  return application
}

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'varde-agent-registry-'))
})

afterAll(async () => {
  await rm(directory, { recursive: true, force: true })
})

test('a built registry is read back as it was written', async () => {
  const file = join(directory, 'registry.json')
  await writeFile(file, JSON.stringify(registry))
  expect(loadRegistry(file)).toEqual(registry)
})

test('a file that is not a registry is refused', async () => {
  const file = join(directory, 'not-a-registry.json')
  await writeFile(file, JSON.stringify({ ...registry, components: [{ name: 'VdSample' }] }))
  expect(() => loadRegistry(file)).toThrow(/not-a-registry\.json/)
})

test('a file that is not JSON is refused, by name', async () => {
  const file = join(directory, 'cut-short.json')
  await writeFile(file, JSON.stringify(registry).slice(0, 40))
  expect(() => loadRegistry(file)).toThrow(/cut-short\.json is not valid JSON/)
})

// Who meets this has installed the package, and has no workspace to build it in.
test('a registry that is not there is said to be missing: the package is incomplete, and is to be installed again', () => {
  const missing = () => loadRegistry(join(directory, 'missing.json'))
  expect(missing).toThrow(/missing\.json/)
  expect(missing).toThrow(/incomplete.*[Rr]einstall `@varde\/agent`/s)
  expect(missing).not.toThrow(/pnpm|--filter/)
})

test('a different installed version is a warning that names both versions', async () => {
  const application = await applicationWith('2.0.0')
  const warning = versionMismatch(registry, application)
  expect(warning).toContain('@varde/vue 1.2.3')
  expect(warning).toContain('2.0.0 is installed')
  // It is read by an agent and printed in CI: it does not say where on this machine the application is.
  expect(warning).not.toContain(application)
  // One sentence: it ends in a full stop, and no other full stop ends a sentence in it.
  expect(warning).toMatch(/\.$/)
  expect(warning).not.toMatch(/\.\s/)
})

test('the installed version is found from a directory inside the application', async () => {
  const application = await applicationWith('2.0.0')
  const inside = join(application, 'src/pages')
  await mkdir(inside, { recursive: true })
  expect(versionMismatch(registry, inside)).toContain('2.0.0')
})

test('the same installed version is no warning', async () => {
  expect(versionMismatch(registry, await applicationWith('1.2.3'))).toBeUndefined()
})

test('where `@varde/vue` is not installed there is no warning', async () => {
  expect(versionMismatch(registry, await mkdtemp(join(directory, 'empty-')))).toBeUndefined()
})
