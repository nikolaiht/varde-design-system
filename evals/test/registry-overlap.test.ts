import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { beforeAll, expect, test } from 'vitest'
import { TASKS as LISTED } from '../tasks/index.ts'

// The registry is what one arm of the eval can read and the other cannot. It may say how a
// component is used, and it may not hold the answer to a task: the copy of a screen, or the
// options of one of its choices. So nothing the registry says in three words or more is also a
// text of a task, and no example offers the options a task offers. The registry is the built
// one: `pnpm build` at the root, or `pnpm --filter @varde/agent build`, comes first.

const TASKS = fileURLToPath(new URL('../tasks', import.meta.url))
const REGISTRY = fileURLToPath(new URL('../../packages/agent/dist/registry.json', import.meta.url))

/** How many words in a row the registry and a task may not share. */
const RUN = 3

/**
 * The runs the registry and a task are allowed to share, as `words()` gives them, each with why
 * it cannot be avoided. Empty: every run found so far was removed from the registry. An entry
 * that is no longer shared fails the last test of this file, so the list cannot outlive its reasons.
 */
const ALLOWED: { run: string; reason: string }[] = []

/**
 * What the ten tasks are about, in the English the guidance is written in: the nouns a sentence
 * needs to name one of their situations. The guidance may say how a component is used, and it
 * illustrates that with situations no task covers, so none of these is in it. Each is a whole
 * word, or words in a row, in any case, and a plural `s` counts.
 */
const TASK_NOUNS = [
  'invoice',
  'subscription',
  'plan',
  'SIM',
  'SIM card',
  'outage',
  'family',
  'family member',
  'data usage',
  'usage',
  'mobile data',
  'extra data',
  'add-on',
  'extra service',
  'payment',
  'paying',
  'overdue',
  'postal code',
]

/** The task nouns the guidance is allowed to use, each with why it cannot be avoided. */
const ALLOWED_NOUNS: { noun: string; where: string; reason: string }[] = [
  {
    noun: 'extra service',
    where: 'VdSwitch useWhen',
    reason:
      'The statement itself, not an illustration of it: that a switch is how an extra service is turned on or off, with what it costs in `description`, is general guidance about the component, and the ruling of fix wave 2 keeps it.',
  },
  {
    noun: 'overdue',
    where: 'VdText props',
    reason: 'General vocabulary: the `danger` tone is "for what is wrong or overdue", which says what the tone means and names no invoice.',
  },
]

/**
 * The words of a text, in lower case and without punctuation. A word is letters and digits. A
 * hyphen or an apostrophe inside a word, and a comma or a full stop between two digits, belong
 * to the word and are left out of it, so "E-post" is `epost` and "3,2 GB" is `32 gb`. Anything
 * else ends a word, so a text in quotes or in an attribute is found where it stands.
 */
function words(text: string): string[] {
  const found = text.toLowerCase().match(/[\p{L}\p{N}]+(?:(?:[-'’]|(?<=\p{N})[.,](?=\p{N}))[\p{L}\p{N}]+)*/gu) ?? []
  return found.map((word) => word.replace(/[-'’.,]/g, ''))
}

/** Every run of `RUN` words in a row in a text, each as the words with one space between them. */
function runsOf(text: string): Set<string> {
  const all = words(text)
  const runs = new Set<string>()
  for (let start = 0; start + RUN <= all.length; start += 1) runs.add(all.slice(start, start + RUN).join(' '))
  return runs
}

/** The text of one section of a brief, without its heading. */
function sectionOf(brief: string, name: string): string {
  const [, after = ''] = brief.split(`\n## ${name}\n`)
  return after.split('\n## ')[0]!
}

/** Every string a module holds: its string literals, and the text of its template literals. Comments are not strings. */
function stringsOf(source: string): string[] {
  const strings: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) strings.push(node.text)
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile('data.ts', source, ts.ScriptTarget.Latest))
  return strings
}

/** Every string value in a JSON value, with where it is: `components[3].examples[0].source`. */
function textsOf(value: unknown, path = ''): { path: string; text: string }[] {
  if (typeof value === 'string') return [{ path, text: value }]
  if (Array.isArray(value)) return value.flatMap((item, index) => textsOf(item, `${path}[${index}]`))
  if (typeof value === 'object' && value !== null)
    return Object.entries(value).flatMap(([key, item]) => textsOf(item, path === '' ? key : `${path}.${key}`))
  return []
}

interface TaskTexts {
  id: string
  /** What the task spells out: the section `## Tekster` of its brief, and each string of its `data.ts`. */
  texts: string[]
  /** The sets of options the task offers: the quoted texts of each line of `## Tekster` that quotes two or more, and the names its data gives. */
  optionSets: string[][]
}

interface RegistryComponent {
  name: string
  examples: { file: string; source: string }[]
}

let tasks: TaskTexts[]
let registry: { components: RegistryComponent[] }

beforeAll(async () => {
  tasks = await Promise.all(
    LISTED.map(async ({ id }) => {
      const tekster = sectionOf(await readFile(join(TASKS, id, 'brief.md'), 'utf8'), 'Tekster')
      const data = await readFile(join(TASKS, id, 'data.ts'), 'utf8')
      const quotedByLine = tekster.split('\n').map((line) => [...line.matchAll(/«([^»]+)»/g)].map(([, quote = '']) => quote))
      const names = [...data.matchAll(/\bname: '([^']+)'/g)].map(([, name = '']) => name)
      return { id, texts: [tekster, ...stringsOf(data)], optionSets: [...quotedByLine, names].filter((set) => set.length >= 2) }
    }),
  )
  registry = JSON.parse(await readFile(REGISTRY, 'utf8')) as typeof registry
})

/** Every run the registry shares with a task: the run, where in the registry, and which task. */
function sharedRuns(): { run: string; registry: string; task: string }[] {
  const ofTask = new Map<string, Set<string>>()
  for (const task of tasks)
    for (const text of task.texts)
      for (const run of runsOf(text)) ofTask.set(run, (ofTask.get(run) ?? new Set()).add(task.id))
  return textsOf(registry).flatMap(({ path, text }) =>
    [...runsOf(text)].filter((run) => ofTask.has(run)).map((run) => ({ run, registry: path, task: [...ofTask.get(run)!].sort().join(', ') })),
  )
}

/** The guidance of the registry: every text but the sources of the examples, which are Norwegian screens and are held to the test above. */
const guidance = () => textsOf(registry).filter(({ path }) => !path.endsWith('.source'))

/** Every task noun in the guidance: the noun and the component and field it is in, as `VdSwitch useWhen` or `VdText props`. */
function nounsInGuidance(): { noun: string; where: string }[] {
  return guidance().flatMap(({ path, text }) => {
    const [, index = '0', field = ''] = /^components\[(\d+)\]\.(.*)$/.exec(path) ?? []
    const component = registry.components[Number(index)]?.name ?? path
    const where = `${component} ${field.replace(/\[\d+\]/g, '').replace(/\.(description|guidance|situation|instead|shows)$/, '')}`
    return TASK_NOUNS.filter((noun) => new RegExp(`(?<![\\p{L}\\p{N}-])${noun}s?(?![\\p{L}\\p{N}-])`, 'iu').test(text)).map((noun) => ({ noun, where }))
  })
}

const sameSet = (a: string[], b: string[]) => {
  const left = new Set(a.map((item) => words(item).join(' ')))
  const right = new Set(b.map((item) => words(item).join(' ')))
  return left.size === right.size && [...left].every((item) => right.has(item))
}

test('the words of a text are found without case and punctuation', () => {
  expect(words('«E-post», 3,2 GB av 10 GB: «Si opp abonnementet?»')).toEqual(['epost', '32', 'gb', 'av', '10', 'gb', 'si', 'opp', 'abonnementet'])
  expect(words('label="Velg en grunn" navn@example.no 49 kr/md.')).toEqual(['label', 'velg', 'en', 'grunn', 'navn', 'example', 'no', '49', 'kr', 'md'])
  expect([...runsOf('Velg en grunn, takk')]).toEqual(['velg en grunn', 'en grunn takk'])
})

test('every task is read: its texts, the strings of its data and the options it offers', () => {
  expect(tasks.map((task) => task.id)).toEqual(LISTED.map((task) => task.id))
  for (const task of tasks) expect(task.texts[0], task.id).toContain('Hovedoverskrift')
  const betalingsinfo = tasks.find((task) => task.id === 'betalingsinfo')!
  expect(betalingsinfo.texts).toContain('Vi fikk ikke lagret endringene. Prøv igjen om litt.')
  expect(betalingsinfo.texts.join('\n')).not.toContain('What the customer has')
  expect(betalingsinfo.optionSets).toContainEqual(['E-post', 'eFaktura', 'Papir'])
  expect(tasks.find((task) => task.id === 'bytt-abonnement')!.optionSets).toContainEqual(['Varde 5 GB', 'Varde 10 GB', 'Varde 15 GB', 'Varde 30 GB'])
})

test('the registry is read: the guidance, the documentation of the props and the source of every example', () => {
  const paths = textsOf(registry).map(({ path }) => path.replace(/\[\d+\]/g, '[]'))
  for (const path of ['components[].useWhen[]', 'components[].accessibility[]', 'components[].props[].description', 'components[].examples[].source'])
    expect(paths).toContain(path)
  expect(registry.components.length).toBeGreaterThanOrEqual(11)
})

test(`no ${RUN} words in a row in the registry are also in the texts or the data of a task`, () => {
  const allowed = new Set(ALLOWED.map(({ run }) => run))
  expect(sharedRuns().filter(({ run }) => !allowed.has(run))).toEqual([])
})

test('the guidance names no situation of a task: none of the nouns the tasks are about is in it', () => {
  // The check finds a noun where there is one, in the plural and in any case, and not inside another word.
  const found = (text: string) => TASK_NOUNS.filter((noun) => new RegExp(`(?<![\\p{L}\\p{N}-])${noun}s?(?![\\p{L}\\p{N}-])`, 'iu').test(text))
  expect(found('Such as Invoices, or a sim card.')).toEqual(['invoice', 'SIM', 'SIM card'])
  expect(found('The plane was simple to explain.')).toEqual([])
  expect(guidance().length).toBeGreaterThan(100)

  const allowed = new Set(ALLOWED_NOUNS.map(({ noun, where }) => `${noun} in ${where}`))
  expect(nounsInGuidance().filter(({ noun, where }) => !allowed.has(`${noun} in ${where}`))).toEqual([])
})

test('no example offers the same options as a task', () => {
  const same: { example: string; task: string; options: string[] }[] = []
  for (const component of registry.components)
    for (const example of component.examples) {
      const labels = [...example.source.matchAll(/\blabel: '([^']+)'/g)].map(([, label = '']) => label)
      if (labels.length < 2) continue
      for (const task of tasks)
        for (const options of task.optionSets)
          if (sameSet(labels, options)) same.push({ example: `${component.name}/${example.file}`, task: task.id, options })
    }
  expect(same).toEqual([])
})

test('every allowed run and noun has a reason and is still there', () => {
  const shared = new Set(sharedRuns().map(({ run }) => run))
  for (const { run, reason } of ALLOWED) {
    expect(reason, run).toMatch(/\S/)
    expect(shared.has(run), `"${run}" is no longer shared, so it is no longer allowed`).toBe(true)
  }
  const named = new Set(nounsInGuidance().map(({ noun, where }) => `${noun} in ${where}`))
  for (const { noun, where, reason } of ALLOWED_NOUNS) {
    expect(reason, noun).toMatch(/\S/)
    expect(named.has(`${noun} in ${where}`), `"${noun}" is no longer in ${where}, so it is no longer allowed`).toBe(true)
  }
})
