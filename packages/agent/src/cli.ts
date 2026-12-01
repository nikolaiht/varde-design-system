#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import type { ParseArgsOptionsConfig } from 'node:util'
import { formatJson, formatText } from './guardrails/format.ts'
import { loadRegistry, versionMismatch } from './registry/load.ts'
import { noSuchComponent } from './registry/nearest.ts'
import { reasonOf } from './registry/reason.ts'
import type { RegistryComponent } from './registry/schema.ts'
import { loadTokens, searchTokens, shownValue } from './tokens/tokens.ts'

// The `varde` command. Results go to stdout and everything else to stderr, and the exit code says
// how it went: 0 for nothing to report, 1 for findings, 2 for something that could not be done.

const USAGE = `Usage: varde <command>

  varde check [paths…] [--format text|json]
      Check \`.vue\` files against the guardrails of Varde. A path is a file or a directory.
      Without paths, every \`.vue\` file under the current directory is checked.
      Exit code: 0 for no findings, 1 for findings, 2 when something could not be checked.

  varde component [name] [--json]
      Without a name, every component and what it is for. With a name, what is known about
      that component: when to use it, its props, events and slots, and its examples.
      \`--json\` prints the same as it is in the registry.

  varde tokens <words…>
      The design tokens that match the words ("subtle text", "card background"), or that are
      nearest to a value ("16px", "#1f6f54", "700", "120ms"). One on a line: how to use it, its
      value in the light theme, for a value whether the token is \`exact\` or the \`nearest\`,
      and what it is for.

  varde mcp
      Start the MCP server a coding agent looks components and tokens up in, and checks code
      with. It speaks the protocol over stdin and stdout, so it is the agent that starts it.

  varde init
      Set the application in the current directory up for a coding agent: the instructions in
      \`AGENTS.md\`, the skill \`build-varde-screen\`, the MCP server in \`.mcp.json\`, and the script
      \`varde:check\` in \`package.json\`. What the files hold already is kept, and it can be run again.

  varde --help
      This text.`

const OK = 0
const FINDINGS = 1
const FAILED = 2

/** What was asked for cannot be done as it was asked: why, and the usage, on stderr. */
class UsageError extends Error {}

/** The options and the other arguments of a command. An option the command does not have is bad usage. */
function parse<const Options extends ParseArgsOptionsConfig>(args: string[], options: Options) {
  try {
    return parseArgs({ args, options: { ...options, help: { type: 'boolean', short: 'h' } }, allowPositionals: true })
  } catch (error) {
    throw new UsageError(reasonOf(error), { cause: error })
  }
}

async function runCheck(args: string[]): Promise<number> {
  const { values, positionals } = parse(args, { format: { type: 'string', default: 'text' } })
  if (values.help) return help()
  if (values.format !== 'text' && values.format !== 'json')
    throw new UsageError(`\`--format\` is \`text\` or \`json\`, not \`${values.format}\`.`)
  // What checks a file is loaded when a file is to be checked: the other commands start without it.
  const { check } = await import('./guardrails/check.ts')
  const result = await check({ cwd: process.cwd(), ...(positionals.length > 0 ? { paths: positionals } : {}) })
  if (result.warning !== undefined) console.error(`Warning: ${result.warning}`)
  console.log(values.format === 'json' ? formatJson(result) : formatText(result))
  if (result.findings.some((finding) => finding.rule === 'check-error')) return FAILED
  return result.findings.length > 0 ? FINDINGS : OK
}

function section(title: string, lines: string[]): string[] {
  return lines.length === 0 ? [] : [`## ${title}`, '', ...lines, '']
}

/**
 * `- first` with the texts after it set in under it. A text that is not there is left out. A text
 * of several paragraphs has every line of it set in, so it is all one item of the list.
 */
function item(first: string, ...more: (string | undefined)[]): string {
  const lines = more.filter((text) => text !== undefined).flatMap((text) => text.split('\n'))
  return [`- ${first}`, ...lines.map((line) => (line === '' ? '' : `  ${line}`))].join('\n')
}

/** A raw element a component replaces, as it would be written, with the condition it is replaced on. */
function replaced({ element, where = [] }: RegistryComponent['replaces'][number]): string {
  const conditions = where.map(({ attribute, values, orMissing }) => {
    const oneOf = values.map((value) => `\`${value}\``).join(', ')
    return `\`${attribute}\` is ${oneOf}${orMissing ? ' or is not set' : ''}`
  })
  return `\`<${element}>\`${conditions.length > 0 ? ` where ${conditions.join(' and ')}` : ''}`
}

/** What the registry holds about a component, as text to read. */
function describe(component: RegistryComponent): string {
  return [
    `# ${component.name}`,
    '',
    component.purpose,
    '',
    `    ${component.import}`,
    '',
    ...section('Use it when', component.useWhen.map((line) => item(line))),
    ...section('Avoid it when', component.avoidWhen.map(({ situation, instead }) => item(`${situation} Use instead: ${instead}`))),
    ...section('Accessibility', component.accessibility.map((line) => item(line))),
    ...section('Composition', component.composition.map((line) => item(line))),
    ...section('Replaces', component.replaces.map((element) => item(replaced(element)))),
    ...section(
      'Props',
      component.props.map((prop) =>
        item(
          `\`${prop.name}\`: \`${prop.type}\`, ${prop.required ? 'required' : 'optional'}${prop.default === undefined ? '' : `, default \`${prop.default}\``}`,
          prop.description,
          prop.guidance,
        ),
      ),
    ),
    ...section('Models (`v-model`)', component.models.map((model) => item(`\`${model.name}\`: \`${model.type}\``, model.description))),
    ...section(
      'Events',
      component.events.map((event) => item(`\`${event.name}\`${event.payload === '' ? '' : `: \`${event.payload}\``}`, event.description, event.guidance)),
    ),
    ...section('Slots', component.slots.map((slot) => item(`\`${slot.name}\``, slot.description, slot.guidance))),
    ...section('Exposed to a template ref', component.exposed.map((exposed) => item(`\`${exposed.name}\`: \`${exposed.type}\``, exposed.description))),
    ...section(
      'Examples',
      component.examples.map((example) => [`### ${example.title}`, '', example.shows, '', '```vue', example.source.trimEnd(), '```'].join('\n')),
    ),
  ]
    .join('\n')
    .trimEnd()
}

function runComponent(args: string[]): number {
  const { values, positionals } = parse(args, { json: { type: 'boolean' } })
  if (values.help) return help()
  const [name, ...extra] = positionals
  if (extra.length > 0) throw new UsageError('`varde component` takes one name.')
  const { components } = loadRegistry()

  if (name === undefined) {
    const width = Math.max(...components.map((component) => component.name.length))
    if (values.json) console.log(JSON.stringify(components.map(({ name, purpose }) => ({ name, purpose })), null, 2))
    else for (const component of components) console.log(`${component.name.padEnd(width)}  ${component.purpose}`)
    return OK
  }

  const component = components.find((candidate) => candidate.name === name)
  if (!component) {
    console.error(noSuchComponent(components, name))
    return FAILED
  }
  console.log(values.json ? JSON.stringify(component, null, 2) : describe(component))
  return OK
}

/**
 * The words are not parsed as options: a value can begin with a dash, as `-4px` does, and so can
 * the custom property of a token. Only `--help` and `-h` are options, and only before a `--`,
 * which says that everything after it is a word.
 */
function runTokens(args: string[]): number {
  const end = args.indexOf('--')
  const options = end === -1 ? args : args.slice(0, end)
  if (options.includes('--help') || options.includes('-h')) return help()
  const words = args.filter((_, index) => index !== end)
  if (words.length === 0) throw new UsageError('`varde tokens` takes the words or the value to search for.')
  const query = words.join(' ')
  const found = searchTokens(loadTokens(), query).tokens.map((token) => [
    `var(${token.cssVar})`,
    shownValue(token),
    // In a search by value: whether the token has that very value, or is the nearest there is.
    ...(token.exact === undefined ? [] : [token.exact ? 'exact' : 'nearest']),
    token.description,
  ])
  if (found.length === 0) console.error(`No token matches \`${query}\`.`)
  // Every column but the last is as wide as the widest in it.
  const width = (column: number) => Math.max(...found.map((line) => line[column]?.length ?? 0))
  for (const line of found) console.log(line.map((cell, column) => (column === line.length - 1 ? cell : cell.padEnd(width(column)))).join('  '))
  return OK
}

/** The version of this package, from its manifest, which is beside the directory this module is in. */
function packageVersion(): string {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
  return manifest.version
}

/**
 * Starts the MCP server for the application in the current directory, on stdin and stdout. From
 * here on stdout is the protocol's: the one thing this says itself, the version warning, is said
 * on stderr. The process goes on until its stdin ends.
 */
async function runMcp(args: string[]): Promise<number> {
  const { values, positionals } = parse(args, {})
  if (values.help) return help()
  if (positionals.length > 0) throw new UsageError('`varde mcp` takes no arguments.')
  // The server and the SDK it is built on are loaded when a server is to be started.
  const [{ createVardeServer }, { StdioServerTransport }] = await Promise.all([
    import('./mcp/server.ts'),
    import('@modelcontextprotocol/sdk/server/stdio.js'),
  ])
  const registry = loadRegistry()
  const cwd = process.cwd()
  const warning = versionMismatch(registry, cwd)
  if (warning !== undefined) console.error(`Warning: ${warning}`)
  await createVardeServer({ registry, tokens: loadTokens(), cwd, version: packageVersion() }).connect(new StdioServerTransport())
  return OK
}

/**
 * Sets the application in the current directory up for a coding agent. A file of the application
 * that cannot be added to is said on stderr, without the usage: the command was run as it should be.
 */
async function runInit(args: string[]): Promise<number> {
  const { values, positionals } = parse(args, {})
  if (values.help) return help()
  if (positionals.length > 0) throw new UsageError('`varde init` takes no arguments.')
  const { init, InitError } = await import('./init/init.ts')
  try {
    const { written, unchanged, notes } = await init({ cwd: process.cwd(), registry: loadRegistry() })
    for (const file of written) console.log(`Wrote ${file}`)
    for (const file of unchanged) console.log(`Unchanged ${file}`)
    for (const note of notes) console.log(note)
  } catch (error) {
    if (!(error instanceof InitError)) throw error
    console.error(error.message)
    return FAILED
  }
  console.log('Restart your coding agent so that it loads the instructions, the skill and the MCP server.')
  return OK
}

function help(): number {
  console.log(USAGE)
  return OK
}

async function run([command, ...args]: string[]): Promise<number> {
  try {
    if (command === undefined || command === '--help' || command === '-h') return help()
    if (command === 'check') return await runCheck(args)
    if (command === 'component') return runComponent(args)
    if (command === 'tokens') return runTokens(args)
    if (command === 'mcp') return await runMcp(args)
    if (command === 'init') return await runInit(args)
    throw new UsageError(`Unknown command \`${command}\`.`)
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    console.error(`${error.message}\n\n${USAGE}`)
    return FAILED
  }
}

try {
  process.exitCode = await run(process.argv.slice(2))
} catch (error) {
  // Something went wrong that is not the doing of whoever ran the command. It is not a finding,
  // so it does not end with the code of one.
  console.error(error)
  process.exitCode = FAILED
}
