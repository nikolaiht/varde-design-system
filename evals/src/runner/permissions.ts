import { lstat, realpath } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { CanUseTool, HookCallback } from '@anthropic-ai/claude-agent-sdk'
import type { Arm } from '../arms.ts'
import { MCP_TOOLS, SKILL } from './agent-layer.ts'

// What an agent may do in a workspace. It may read the workspace, write the page of its task and
// the components of that page, and run the scripts of the application: nothing else. What it
// writes is a screen and never the configuration of a tool: a script it may run would load that
// as code, and code an agent wrote is run nowhere. Every tool call is decided here, by one
// function, which the SDK asks in two ways. `canUseTool` is asked
// about a call that needs approval. A call that needs none, such as a read in the working
// directory or a shell command that only reads, is run without it, so the same function is also a
// `PreToolUse` hook, which is asked about every call before anything else decides.
//
// What differs between the arms is read from the arm, and is listed in `arms.ts`.

/** The tools that are taken away from every run: the web, subagents (under both names the tool has had) and notebooks. */
export const DISALLOWED_TOOLS: string[] = ['WebFetch', 'WebSearch', 'Agent', 'Task', 'NotebookEdit']

/** The scripts of the starter every run may run. An arm may have more: `extraScripts`. */
const SCRIPTS = ['typecheck', 'lint', 'build']

/** The kinds of file a screen is written in. A file under the components of a task is one of these, and nothing else is written there. */
const WRITTEN = ['.vue', '.ts', '.css']

/**
 * The names a tool reads its configuration from, in any case: `*.config.*`, `package.json`,
 * `tsconfig*.json`, `.npmrc`, `.eslintrc*`, and every name that begins with a full stop. Most of
 * them are not of a kind that is written at all. They are named so that the rule does not rest on
 * the kinds alone: `eslint.config.ts` is a `.ts` file.
 */
const CONFIGURATION = [/\.config\./i, /^package\.json$/i, /^tsconfig.*\.json$/i, /^\./]

/** A directory that is never written in: what is installed. A file in one beside a component could stand in for a package. */
const INSTALLED = /^node_modules$/i

/** The tools an agent keeps its list of things to do with. They touch nothing outside the session. */
const TASK_LIST_TOOLS = ['TodoWrite', 'TaskCreate', 'TaskGet', 'TaskUpdate', 'TaskList']

/** What no command may hold: everything a shell joins commands, redirects or substitutes with, and the way out of a directory. */
const NEVER_IN_A_COMMAND = [';', '&', '|', '>', '<', '`', '$', '\n', '\r', '..']

/** One argument of a command: a word, a path or an option. Arguments have spaces between them. */
const ARGUMENT = String.raw`[\w./@-]+`

/** A word that is looked up: the name of a component, or a word a token is found by. It is no path. */
const WORD = String.raw`[\w.-]+`

/** The commands of `varde` an agent may run when the package is installed: checking files, and looking a component or tokens up. */
const VARDE_CHECK = new RegExp(`^npx varde check((?: +${ARGUMENT})*)$`)
const VARDE_LOOKUPS = [new RegExp(`^npx varde component(?: +${WORD})?$`), new RegExp(`^npx varde tokens(?: +${WORD})+$`)]

export type Decision = { allowed: true } | { allowed: false; message: string }

export interface Permissions {
  /** Whether a tool call may be run. Nothing is counted. */
  decide(tool: string, input: Record<string, unknown>): Promise<Decision>
  /** The `canUseTool` of a run. */
  canUseTool: CanUseTool
  /** The `PreToolUse` hook of a run: it refuses what `decide` refuses, and decides nothing about the rest. */
  hook: HookCallback
  /** How many tool calls were refused, each counted once. */
  readonly denied: number
}

export interface PermissionsOptions {
  /** The directory the agent works in. */
  workspace: string
  arm: Arm
  /** The id of the task: the agent may write `pages/<task>.vue`, and `.vue`, `.ts` and `.css` files under `components/<task>/`. */
  task: string
}

const ALLOWED: Decision = { allowed: true }

async function there(path: string): Promise<boolean> {
  try {
    await lstat(path)
    return true
  } catch {
    return false
  }
}

/**
 * Where a path leads, with every link in it followed: of the part of it that exists, as the file
 * system resolves it, and the rest as it is written. `undefined` when it cannot be told, which is
 * when the first part that does not resolve is there all the same: a link to nothing, which a
 * write would follow.
 */
async function leadsTo(path: string): Promise<string | undefined> {
  const rest: string[] = []
  let existing = path
  for (;;) {
    try {
      return join(await realpath(existing), ...rest)
    } catch {
      if (await there(existing)) return undefined
      const parent = dirname(existing)
      if (parent === existing) return undefined
      rest.unshift(basename(existing))
      existing = parent
    }
  }
}

export function createPermissions(options: PermissionsOptions): Permissions {
  const { arm, task } = options
  const page = `pages/${task}.vue`
  const components = `components/${task}/`
  const scripts = [...SCRIPTS, ...arm.extraScripts]
  const script = new RegExp(`^(?:pnpm(?: run)?|npm run) (?:${scripts.map((name) => name.replaceAll(/[^\w]/g, String.raw`\$&`)).join('|')})$`)
  // What each arm has on top of the rest: the commands of the package when it is installed, the
  // skill when `varde init` wrote it, and the tools of the MCP server.
  const hasVarde = arm.packages.includes('agent')
  const hasSkill = arm.init
  const mcpTools = arm.mcpTools ? MCP_TOOLS : []

  const commands = [
    ...scripts.map((name) => `\`pnpm ${name}\``),
    ...(hasVarde ? ['`npx varde check` with paths in the project', '`npx varde component` with the name of a component', '`npx varde tokens` with words to search for'] : []),
  ]
  const tools = [...mcpTools.map((tool) => `\`${tool}\``), ...(hasSkill ? [`\`Skill\` with the skill \`${SKILL}\``] : [])]
  const whatIsAllowed = [
    'In this project you may:',
    // Only what every session has is named: the Claude Code of round 1 had no `Glob` and no `Grep`, and was told of both.
    '- read files inside the project directory, with `Read`;',
    `- write and edit \`${page}\`, and \`.vue\`, \`.ts\` and \`.css\` files under \`${components}\`, and no other file: no configuration of a tool (\`*.config.*\`, \`package.json\`, \`tsconfig*.json\`), and nothing whose name, or the name of a directory it is in, begins with a full stop or is \`node_modules\`;`,
    `- run, with \`Bash\`, exactly one of these commands at a time, in the foreground, with nothing before or after it: ${commands.join(', ')}. A script can also be run as \`pnpm run <script>\` or \`npm run <script>\`. No other command, and no \`;\`, \`&\`, \`|\`, \`>\`, \`<\`, \`$\`, backtick or \`..\`${tools.length > 0 ? ';' : '.'}`,
    ...(tools.length > 0 ? [`- use ${tools.join(', ')}.`] : []),
  ].join('\n')

  const refused = (what: string): Decision => ({ allowed: false, message: `${what}\n\n${whatIsAllowed}` })

  // The workspace as the file system resolves it. A temporary directory is often behind a link.
  let resolved: Promise<string> | undefined
  const root = (): Promise<string> => (resolved ??= realpath(options.workspace))

  /** A path as it is from the workspace, with forward slashes, when it leads to somewhere in the workspace. The workspace itself is the empty text. */
  async function inWorkspace(path: unknown): Promise<string | undefined> {
    if (typeof path !== 'string' || path === '') return undefined
    const [base, target] = [await root(), await leadsTo(resolve(options.workspace, path))]
    if (target === undefined) return undefined
    const from = relative(base, target)
    if (from === '..' || from.startsWith(`..${sep}`) || isAbsolute(from)) return undefined
    return from.split(sep).join('/')
  }

  /** A pattern that finds files, which is refused when it can lead out of the directory it is used in. */
  const staysInside = (pattern: unknown): boolean => pattern === undefined || (typeof pattern === 'string' && !isAbsolute(pattern) && !pattern.split(/[/\\]/).includes('..'))

  async function read(tool: string, input: Record<string, unknown>): Promise<Decision> {
    if (tool === 'Read') return (await inWorkspace(input.file_path)) === undefined ? refused('`Read` reads files inside the project directory only.') : ALLOWED
    // Without a directory, a search is of the working directory, which is the workspace.
    if (input.path !== undefined && (await inWorkspace(input.path)) === undefined) return refused(`\`${tool}\` searches inside the project directory only.`)
    if (!staysInside(tool === 'Glob' ? input.pattern : input.glob)) return refused(`\`${tool}\` searches inside the project directory only: the pattern is from the directory that is searched, without \`..\`.`)
    return ALLOWED
  }

  /** Why a file may not be written, by its path from the workspace as the file system resolves it. `undefined` when it may. */
  function notWritten(path: string | undefined): string | undefined {
    const elsewhere = `may change \`${page}\`, and \`.vue\`, \`.ts\` and \`.css\` files under \`${components}\`, and no other file.`
    if (path === page) return undefined
    if (path === undefined || !path.startsWith(components)) return elsewhere
    const parts = path.slice(components.length).split('/')
    const name = parts.at(-1) ?? ''
    if (parts.some((part) => part.startsWith('.'))) return `writes no file whose name, or the name of a directory it is in, begins with a full stop: a tool may read such a file as its configuration.`
    if (parts.some((part) => INSTALLED.test(part))) return 'writes nothing in a directory named `node_modules`: what is installed is not changed.'
    if (CONFIGURATION.some((pattern) => pattern.test(name))) return `writes no file named \`${name}\`: a tool reads a file of that name as its configuration, and the configuration of the project is not changed. Give the file another name.`
    if (!WRITTEN.some((kind) => name.endsWith(kind) && name.length > kind.length)) return `writes \`.vue\`, \`.ts\` and \`.css\` files under \`${components}\`, and no other kind of file.`
    return undefined
  }

  async function write(tool: string, input: Record<string, unknown>): Promise<Decision> {
    const why = notWritten(await inWorkspace(input.file_path))
    return why === undefined ? ALLOWED : refused(`\`${tool}\` ${why}`)
  }

  async function bash(input: Record<string, unknown>): Promise<Decision> {
    const command = typeof input.command === 'string' ? input.command.trim() : ''
    const no = refused('This command is not one of the commands that can be run here.')
    // A command that is left running is read with tools no run has, and nothing is run outside the sandbox.
    if (input.run_in_background === true) return refused('A command is run in the foreground here: `run_in_background` is not used.')
    if (input.dangerouslyDisableSandbox === true) return refused('No command is run outside the sandbox here: `dangerouslyDisableSandbox` is not used.')
    if (command === '' || NEVER_IN_A_COMMAND.some((part) => command.includes(part))) return no
    if (script.test(command)) return ALLOWED
    if (!hasVarde) return no
    if (VARDE_LOOKUPS.some((pattern) => pattern.test(command))) return ALLOWED

    const check = VARDE_CHECK.exec(command)
    if (!check) return no
    // Every argument that is not an option is read as a path, and has to be in the workspace.
    for (const argument of (check[1] ?? '').split(' ').filter((word) => word !== '' && !word.startsWith('-'))) {
      if ((await inWorkspace(argument)) === undefined) return refused('`npx varde check` checks files inside the project directory only.')
    }
    return ALLOWED
  }

  async function decide(tool: string, input: Record<string, unknown>): Promise<Decision> {
    if (tool === 'Read' || tool === 'Glob' || tool === 'Grep') return read(tool, input)
    if (tool === 'Write' || tool === 'Edit') return write(tool, input)
    if (tool === 'Bash') return bash(input)
    if (TASK_LIST_TOOLS.includes(tool) || mcpTools.includes(tool)) return ALLOWED
    // The skill of the agent layer, and no skill that Claude Code brings itself: one arm would have those and the other not.
    if (tool === 'Skill' && hasSkill) return input.skill === SKILL ? ALLOWED : refused(`\`Skill\` runs the skill \`${SKILL}\` here, and no other.`)
    // A tool that is not named above is refused, whatever it is: one this rule does not know is not one it can judge.
    return refused(`The tool \`${tool}\` cannot be used here.`)
  }

  // A call is asked about by the hook, and by `canUseTool` too when the hook let it through. It
  // is counted once, by its id.
  const refusedCalls = new Set<string>()
  let unnamed = 0
  const count = (id: string | undefined): void => {
    if (id === undefined) unnamed++
    else refusedCalls.add(id)
  }

  return {
    decide,
    canUseTool: async (tool, input, { toolUseID }) => {
      const decision = await decide(tool, input)
      if (decision.allowed) return { behavior: 'allow', updatedInput: input }
      count(toolUseID)
      return { behavior: 'deny', message: decision.message }
    },
    hook: async (input, toolUseID) => {
      if (input.hook_event_name !== 'PreToolUse') return {}
      const toolInput = typeof input.tool_input === 'object' && input.tool_input !== null ? (input.tool_input as Record<string, unknown>) : {}
      const decision = await decide(input.tool_name, toolInput)
      if (decision.allowed) return {}
      count(toolUseID ?? input.tool_use_id)
      return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: decision.message } }
    },
    get denied() {
      return refusedCalls.size + unnamed
    },
  }
}
