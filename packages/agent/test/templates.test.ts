import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { expect, test } from 'vitest'
import { parse } from 'yaml'
import { agentsMd, MCP_SERVER_ENTRY, SKILL_MD } from '../src/init/templates.ts'
import { createVardeServer } from '../src/mcp/server.ts'
import { loadRegistry } from '../src/registry/load.ts'
import { RegistryComponentSchema } from '../src/registry/schema.ts'
import type { RegistryComponent } from '../src/registry/schema.ts'
import { loadTokens } from '../src/tokens/tokens.ts'

// The two texts `varde init` writes, read against the registry and the MCP server they describe:
// what they name must exist. The package is built before these tests run.

const registry = loadRegistry()
const AGENTS_MD = agentsMd(registry)
const TEXTS = { 'AGENTS.md': AGENTS_MD, 'SKILL.md': SKILL_MD }

function componentCalled(name: string): RegistryComponent {
  const component = registry.components.find((candidate) => candidate.name === name)
  if (!component) throw new Error(`The registry has no ${name}.`)
  return component
}

/** The line of a text that has the phrase in it. There is to be one. */
function lineWith(text: string, phrase: string): string {
  const lines = text.split('\n').filter((line) => line.includes(phrase))
  expect(lines, phrase).toHaveLength(1)
  return lines[0] ?? ''
}

/** What is written as code in a text: everything between two backticks on a line. */
function codeSpans(text: string): string[] {
  return [...text.matchAll(/`([^`\n]+)`/g)].map((match) => match[1] ?? '')
}

/** The names of the tools the MCP server has, asked for as an agent asks. */
async function toolNames(): Promise<string[]> {
  const server = createVardeServer({ registry, tokens: loadTokens(), cwd: process.cwd(), version: '0.0.0' })
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'test', version: '0.0.0' })
  await Promise.all([server.connect(serverSide), client.connect(clientSide)])
  const { tools } = await client.listTools()
  await client.close()
  return tools.map((tool) => tool.name)
}

test('the section of `AGENTS.md` is between its two markers', () => {
  const lines = AGENTS_MD.split('\n')
  expect(lines[0]).toBe('<!-- varde:start -->')
  expect(lines[1]).toBe('## Varde design system')
  expect(lines.at(-1)).toBe('<!-- varde:end -->')
  expect(AGENTS_MD).not.toContain('{{')
})

test('the section lists every component with its purpose, sorted by name, under its last heading', () => {
  const list = AGENTS_MD.slice(AGENTS_MD.indexOf('### Components\n')).split('\n').slice(2, -1)
  const sorted = [...registry.components].sort((a, b) => (a.name < b.name ? -1 : 1))
  expect(list).toEqual(sorted.map((component) => `- \`${component.name}\`: ${component.purpose}`))
  expect(list.length).toBeGreaterThan(0)
})

test('the section is at most 60 lines', () => {
  expect(AGENTS_MD.split('\n').length).toBeLessThanOrEqual(60)
})

// The sentence of rule 1 is written by hand, and what a component replaces is in the registry.
test('rule 1 names every element a component replaces, and no other', () => {
  const rule = lineWith(AGENTS_MD, 'Never use a raw HTML element that a Varde component replaces')
  expect(rule).toBe(
    '1. Build screens from Varde components. Never use a raw HTML element that a Varde component replaces: `<button>`, a text or radio `<input>`, a checkbox `<input>` with `role="switch"`, `<dialog>`, `<meter>`, `<h1>` to `<h6>`.',
  )
  // The elements as the sentence names them, with `<h1>` to `<h6>` as the six it stands for.
  const named = new Set([...rule.replace('`<h1>` to `<h6>`', '`<h1>` `<h2>` `<h3>` `<h4>` `<h5>` `<h6>`').matchAll(/`<([a-z0-9]+)>`/g)].map((match) => match[1]))
  const replaced = registry.components.flatMap((component) => component.replaces)
  expect([...named].sort()).toEqual([...new Set(replaced.map(({ element }) => element))].sort())

  // An element that is replaced on a condition is named with it: the first value of `type`, which
  // is the kind of input, and any other attribute as it is written.
  const conditional = replaced.filter(({ where = [] }) => where.length > 0)
  expect(conditional.map(({ element }) => element)).toEqual(['input', 'input', 'input'])
  const kinds: string[] = []
  for (const { where = [] } of conditional)
    for (const { attribute, values } of where) {
      if (attribute === 'type') kinds.push(values[0] ?? '')
      else expect(rule).toContain(`\`${attribute}="${values[0]}"\``)
    }
  expect(kinds.sort()).toEqual(['checkbox', 'radio', 'text'])
  expect(rule).toContain('a text or radio `<input>`')
  expect(rule).toContain('a checkbox `<input>` with `role="switch"`')
})

// Each row is something a sentence relies on: the sentence, found by a phrase of it, how it names
// the member, and the components the member must be on. A sentence about every field names what
// the fields listed have.
// `called` is what the sentence calls the component, where it does not write its name.
const MEMBERS: { text: keyof typeof TEXTS; phrase: string; names: string; kind: 'props' | 'exposed'; member: string; on: string[]; called?: string }[] = [
  { text: 'SKILL.md', phrase: 'for the page, and lower levels', names: '`level`', kind: 'props', member: 'level', on: ['VdHeading'] },
  { text: 'SKILL.md', phrase: 'for the page, and lower levels', names: '`size`', kind: 'props', member: 'size', on: ['VdHeading'] },
  { text: 'SKILL.md', phrase: 'Space things with', names: '`gap`', kind: 'props', member: 'gap', on: ['VdStack'] },
  { text: 'SKILL.md', phrase: 'A text field and a switch have a', names: '`label`', kind: 'props', member: 'label', on: ['VdTextField'], called: 'A text field' },
  { text: 'SKILL.md', phrase: 'A text field and a switch have a', names: '`label`', kind: 'props', member: 'label', on: ['VdSwitch'], called: 'a switch' },
  { text: 'SKILL.md', phrase: 'A text field and a switch have a', names: '`description`', kind: 'props', member: 'description', on: ['VdTextField'], called: 'A text field' },
  { text: 'SKILL.md', phrase: 'A text field and a switch have a', names: '`description`', kind: 'props', member: 'description', on: ['VdSwitch'], called: 'a switch' },
  { text: 'SKILL.md', phrase: 'A text field and a switch have a', names: '`description`', kind: 'props', member: 'description', on: ['VdRadioGroup'], called: 'a radio group' },
  { text: 'SKILL.md', phrase: 'A text field and a switch have a', names: '`legend`', kind: 'props', member: 'legend', on: ['VdRadioGroup'], called: 'a radio group a `legend`' },
  { text: 'SKILL.md', phrase: 'Pass the error of', names: '`error`', kind: 'props', member: 'error', on: ['VdTextField', 'VdRadioGroup'] },
  { text: 'SKILL.md', phrase: 'After a failed submit', names: '`focus()`', kind: 'exposed', member: 'focus', on: ['VdTextField', 'VdRadioGroup', 'VdSwitch'] },
  { text: 'SKILL.md', phrase: 'must be announced', names: '`open`', kind: 'props', member: 'open', on: ['VdAlert'] },
  { text: 'SKILL.md', phrase: 'must be announced', names: '`announce`', kind: 'props', member: 'announce', on: ['VdAlert'] },
  { text: 'SKILL.md', phrase: 'is confirmed in a', names: 'title', kind: 'props', member: 'title', on: ['VdDialog'] },
]

test.each(MEMBERS)('$text: $names in "$phrase" is one of the $kind of $on', ({ text, phrase, names, kind, member, on }) => {
  const sentence = lineWith(TEXTS[text], phrase)
  expect(sentence).toContain(names)
  for (const name of on) expect(componentCalled(name)[kind].map((each) => each.name), name).toContain(member)
})

test('a sentence about one component names that component', () => {
  for (const { text, phrase, on, called } of MEMBERS) {
    if (on.length > 1) continue
    expect(lineWith(TEXTS[text], phrase), phrase).toContain(called ?? `\`${on[0]}\``)
  }
})

test('every component a text names is in the registry', () => {
  const names = registry.components.map((component) => component.name)
  for (const [file, text] of Object.entries(TEXTS)) {
    const named = text.match(/\bVd[A-Z]\w*/g) ?? []
    expect(named.length, file).toBeGreaterThan(0)
    for (const name of named) expect(names, `${name} in ${file}`).toContain(name)
  }
  // The skill names the components its steps are about.
  for (const name of ['VdHeading', 'VdStack', 'VdCard', 'VdAlert', 'VdDialog']) expect(SKILL_MD).toContain(`\`${name}\``)
})

test('every tool a text names is a tool of the MCP server, and each text names all four', async () => {
  const tools = await toolNames()
  expect(tools).toHaveLength(4)
  for (const [file, text] of Object.entries(TEXTS)) {
    const named = new Set(codeSpans(text).filter((span) => /^[a-z]+_[a-z_]+$/.test(span)))
    expect([...named].sort(), file).toEqual([...tools].sort())
  }
})

// A word written as code that is not a tool is a prop, a method or a field of what `get_component`
// answers with. One that is added to a text is added here, where it is checked, or it fails.
test('every other name written as code is a member in the table above, or a field of a component in the registry', () => {
  const fields = ['avoidWhen', 'accessibility', 'composition']
  for (const field of fields) expect(Object.keys(RegistryComponentSchema.shape)).toContain(field)
  expect(lineWith(SKILL_MD, 'call `get_component` and read')).toContain('`avoidWhen`, `accessibility` and `composition`')

  const known = new Set([...MEMBERS.map(({ names }) => names.replaceAll('`', '')), ...fields, 'novalidate'])
  for (const [file, text] of Object.entries(TEXTS)) {
    const words = codeSpans(text).filter((span) => /^[a-z][A-Za-z]*(?:\(\))?$/.test(span))
    for (const word of words) expect(known, `\`${word}\` in ${file}`).toContain(word)
  }
})

test('the frontmatter of the skill is YAML with a name, which is the name of its directory, and a description', () => {
  const [, frontmatter, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(SKILL_MD) ?? []
  expect(frontmatter).toBeDefined()
  const fields = parse(frontmatter ?? '') as Record<string, unknown>
  expect(Object.keys(fields)).toEqual(['name', 'description'])
  expect(fields.name).toBe('build-varde-screen')
  expect(fields.description).toBe(
    'Build or change a screen with the Varde design system. Use whenever you write or edit a .vue page or component in this application.',
  )
  expect(body).toMatch(/^\n# Build a screen with Varde\n/)
  expect(SKILL_MD.endsWith('in its place.\n')).toBe(true)
})

test('the commands the texts give are commands of `varde`, and the script is the one `init` adds', () => {
  expect(AGENTS_MD).toContain('| See which components exist | `list_components` | `npx varde component` |')
  expect(AGENTS_MD).toContain("| Read one component's props, guidance and examples | `get_component` | `npx varde component VdButton` |")
  expect(AGENTS_MD).toContain('| Find a token by purpose or by value | `search_tokens` | `npx varde tokens subtle text` |')
  expect(AGENTS_MD).toContain('| Check a file or a snippet | `check_code` | `npm run varde:check` |')
  expect(SKILL_MD).toContain('or run `npm run varde:check`')
})

test('the MCP server is started with Node from the installed package, by a command that downloads nothing', () => {
  expect(MCP_SERVER_ENTRY).toEqual({ command: 'node', args: ['node_modules/@varde/agent/dist/cli.js', 'mcp'] })
})

// The texts are measured in evals, so they are not written to the tasks they are measured on.
const EVAL_TASKS = [
  'abonnement-oversikt',
  'dataforbruk',
  'bytt-abonnement',
  'faktura-liste',
  'betalingsinfo',
  'tjenester',
  'sim-bestilling',
  'si-opp',
  'familie',
  'driftsmelding',
  'smoke',
]

test('neither text names another design system or an eval task', () => {
  for (const [file, text] of Object.entries(TEXTS)) {
    expect(text, file).not.toMatch(/telenor/i)
    for (const task of EVAL_TASKS) expect(text.toLowerCase(), `${task} in ${file}`).not.toContain(task)
  }
})

// A switch has no `error` prop and a radio group has no `label`: the two sentences say which
// field has what, in these words.
test('the skill says which fields have a label, a legend and an error', () => {
  expect(TEXTS['SKILL.md']).toContain('\n- A text field and a switch have a `label`, a radio group a `legend`. Help text goes in `description`.\n')
  expect(TEXTS['SKILL.md']).toContain(
    '\n- Pass the error of a text field or a radio group through its `error` prop, with a message that says how to fix it.\n',
  )
  expect(componentCalled('VdSwitch').props.map((prop) => prop.name)).not.toContain('error')
  expect(componentCalled('VdRadioGroup').props.map((prop) => prop.name)).not.toContain('label')
})
