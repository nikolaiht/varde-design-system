import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as z from 'zod'
import { createExtractor } from './extract.ts'
import type { Extracted } from './extract.ts'
import { reasonOf } from './reason.ts'
import { REGISTRY_SCHEMA_ID, RegistrySchema } from './schema.ts'
import type { Registry, RegistryComponent } from './schema.ts'

// Builds the registry from a components directory: `<Name>/<Name>.vue`, the meta file
// `<Name>/<Name>.meta.ts` beside it, and the examples in `<Name>/examples/`. What is read from a
// component and what is written about it are merged, and checked against each other on the way,
// so the two cannot drift apart without the build saying so. This module runs when the registry
// is built and is not part of what the package ships.

export interface BuildRegistryOptions {
  /** The directory that holds one directory for each component. */
  componentsDir: string
  /** The `tsconfig.json` of the project the components are in. */
  tsconfig: string
  /** The version of `@varde/vue` the components are read from. */
  version: string
}

/**
 * The registry was not built. `problems` names every problem that was found, not only the first.
 * Where a problem is something that was thrown, while a component was read or its meta file was
 * loaded, `cause` is what was thrown: the error itself when there is one, and an `AggregateError`
 * of them when there are several. A problem between a component and its meta file has no cause.
 */
export class RegistryError extends Error {
  problems: string[]

  constructor(problems: string[], thrown: unknown[] = []) {
    super(
      `The registry was not built:\n${problems.map((problem) => `- ${problem}`).join('\n')}`,
      thrown.length === 0 ? undefined : { cause: thrown.length === 1 ? thrown[0] : new AggregateError(thrown) },
    )
    this.name = 'RegistryError'
    this.problems = problems
  }
}

/**
 * The shape of the default export of a meta file: `ComponentMeta` in `@varde/vue`. The type holds
 * the author to it where the file is type-checked, and this holds what is loaded to it, cast or
 * not. It is strict at every level, an entry of `replaces` and a condition in its `where`
 * included: a key it does not know is a mistyped one, and would otherwise be dropped without a
 * word. Only the keys are checked here. What a text may hold is the registry schema's to say.
 */
const AuthoredMetaSchema = z.strictObject({
  purpose: z.string(),
  useWhen: z.array(z.string()),
  avoidWhen: z.array(z.strictObject({ situation: z.string(), instead: z.string() })),
  accessibility: z.array(z.string()),
  composition: z.array(z.string()),
  replaces: z.array(
    z.strictObject({
      element: z.string(),
      where: z
        .array(z.strictObject({ attribute: z.string(), values: z.array(z.string()), orMissing: z.boolean().optional() }))
        .optional(),
    }),
  ),
  props: z.record(z.string(), z.string()).optional(),
  slots: z.record(z.string(), z.string()).optional(),
  events: z.record(z.string(), z.string()).optional(),
  examples: z.array(z.strictObject({ file: z.string(), title: z.string(), shows: z.string() })),
})

type AuthoredMeta = z.infer<typeof AuthoredMetaSchema>

/** Where in a value a schema found something wrong, with what: `examples.0.title: …`. */
function describeIssue(issue: z.core.$ZodIssue, from = 0): string {
  const path = issue.path.slice(from).join('.')
  return path === '' ? issue.message : `${path}: ${issue.message}`
}

/** The names of the examples of a component: the `.vue` files in its `examples` directory. */
async function exampleNames(directory: string): Promise<string[]> {
  if (!existsSync(directory)) return []
  const files = await readdir(directory)
  return files
    .filter((file) => file.endsWith('.vue'))
    .map((file) => basename(file, '.vue'))
    .sort()
}

/** What is wrong between a component and its meta file. Empty when the two agree. */
function driftProblems(extracted: Extracted, meta: AuthoredMeta, examplesOnDisk: string[]): string[] {
  const problems: string[] = []

  const guided = [
    ['prop', meta.props, extracted.props],
    ['slot', meta.slots, extracted.slots],
    ['event', meta.events, extracted.events],
  ] as const
  for (const [kind, guidance, members] of guided)
    for (const name of Object.keys(guidance ?? {}))
      if (!members.some((member) => member.name === name))
        problems.push(`the meta file has guidance for the ${kind} \`${name}\`, and the component has no such ${kind}.`)

  const described = [
    ['prop', extracted.props],
    ['model', extracted.models],
    ['event', extracted.events],
    ['slot', extracted.slots],
    ['exposed member', extracted.exposed],
  ] as const
  for (const [kind, members] of described)
    for (const member of members)
      if (member.description === '')
        problems.push(
          `the ${kind} \`${member.name}\` has no description. Write a JSDoc comment on it in ${extracted.name}.vue.`,
        )

  const listed = meta.examples.map((example) => example.file)
  for (const file of new Set(listed)) {
    if (!examplesOnDisk.includes(file))
      problems.push(`the meta file lists the example \`${file}\`, and there is no examples/${file}.vue.`)
    if (listed.indexOf(file) !== listed.lastIndexOf(file))
      problems.push(`the meta file lists the example \`${file}\` more than once.`)
  }
  for (const file of examplesOnDisk)
    if (!listed.includes(file)) problems.push(`examples/${file}.vue is not listed under \`examples\` in the meta file.`)

  if (meta.purpose.trim() === '') problems.push('`purpose` in the meta file is empty.')
  if (meta.useWhen.length === 0) problems.push('`useWhen` in the meta file is empty.')
  if (meta.accessibility.length === 0) problems.push('`accessibility` in the meta file is empty.')
  for (const field of ['useWhen', 'accessibility', 'composition'] as const)
    if (meta[field].some((entry) => entry.trim() === ''))
      problems.push(`an entry of \`${field}\` in the meta file is empty.`)

  return problems
}

/** One record of the registry: what was written about the component, around what was read from it. */
async function mergeComponent(extracted: Extracted, meta: AuthoredMeta, examplesDir: string): Promise<RegistryComponent> {
  const withGuidance = <Member extends { name: string }>(member: Member, guidance: Record<string, string> | undefined) => {
    const text = guidance?.[member.name]
    return text === undefined ? member : { ...member, guidance: text }
  }
  return {
    name: extracted.name,
    import: `import { ${extracted.name} } from '@varde/vue'`,
    purpose: meta.purpose,
    useWhen: meta.useWhen,
    avoidWhen: meta.avoidWhen,
    accessibility: meta.accessibility,
    composition: meta.composition,
    replaces: meta.replaces,
    props: extracted.props.map((prop) => withGuidance(prop, meta.props)),
    models: extracted.models,
    events: extracted.events.map((event) => withGuidance(event, meta.events)),
    slots: extracted.slots.map((slot) => withGuidance(slot, meta.slots)),
    exposed: extracted.exposed,
    examples: await Promise.all(
      meta.examples.map(async (example) => ({
        ...example,
        source: await readFile(join(examplesDir, `${example.file}.vue`), 'utf8'),
      })),
    ),
  }
}

/**
 * Builds the registry of the components in `componentsDir`. Throws a `RegistryError` that names
 * every problem found when a component and its meta file do not agree, or a meta file is missing.
 */
export async function buildRegistry(options: BuildRegistryOptions): Promise<Registry> {
  const { componentsDir, tsconfig, version } = options
  const extract = createExtractor(tsconfig)
  const entries = await readdir(componentsDir, { withFileTypes: true })
  const names = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  const problems: string[] = []
  const thrown: unknown[] = []
  const components: RegistryComponent[] = []
  for (const name of names) {
    const directory = join(componentsDir, name)
    const report = (found: string[]): void => {
      problems.push(...found.map((problem) => `${name}: ${problem}`))
    }

    const componentFile = join(directory, `${name}.vue`)
    if (!existsSync(componentFile)) {
      report([`there is no ${name}.vue in the directory.`])
      continue
    }
    const metaFile = join(directory, `${name}.meta.ts`)
    if (!existsSync(metaFile)) {
      report([`there is no ${name}.meta.ts beside the component.`])
      continue
    }

    let module: { default?: unknown }
    try {
      module = (await import(pathToFileURL(metaFile).href)) as { default?: unknown }
    } catch (error) {
      report([`the meta file could not be loaded: ${reasonOf(error)}`])
      thrown.push(error)
      continue
    }
    const authored = AuthoredMetaSchema.safeParse(module.default)
    if (!authored.success) {
      report(authored.error.issues.map((issue) => `the meta file is not a \`ComponentMeta\`: ${describeIssue(issue)}`))
      continue
    }

    let extracted: Extracted
    try {
      extracted = extract(componentFile)
    } catch (error) {
      report([`could not be read: ${reasonOf(error)}`])
      thrown.push(error)
      continue
    }
    const examplesDir = join(directory, 'examples')
    const drift = driftProblems(extracted, authored.data, await exampleNames(examplesDir))
    if (drift.length > 0) {
      report(drift)
      continue
    }
    components.push(await mergeComponent(extracted, authored.data, examplesDir))
  }

  // The last word is the schema's: it also refuses what no rule above names, an empty title of
  // an example for one.
  const registry = RegistrySchema.safeParse({
    $schema: REGISTRY_SCHEMA_ID,
    package: { name: '@varde/vue', version },
    components,
  })
  if (!registry.success)
    for (const issue of registry.error.issues) {
      const component = issue.path[0] === 'components' ? components[Number(issue.path[1])] : undefined
      problems.push(component ? `${component.name}: ${describeIssue(issue, 2)}` : describeIssue(issue))
    }

  if (problems.length > 0 || !registry.success) throw new RegistryError(problems, thrown)
  return registry.data
}
