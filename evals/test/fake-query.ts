import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { Options } from '@anthropic-ai/claude-agent-sdk'
import type { Query } from '../src/runner/index.ts'

// A `query` that calls nothing: it does what a script says, in the workspace it is given. A tool
// call of the script is asked about the way the SDK asks: a tool that is taken away is not there,
// the `PreToolUse` hooks are asked first, and `canUseTool` after them. What is allowed is done,
// when it is a file being written or read, so a test sees what a run leaves behind.

/** The model of the eval: a command checks a stored round against it, so a round a test makes is of it. */
export { MODEL } from '../src/runner/model.ts'
import { MODEL } from '../src/runner/model.ts'
export const CLAUDE_CODE_VERSION = '2.1.999'

export type Step =
  /** A message, yielded as it is. */
  | { message: Record<string, unknown> }
  /** A tool call by the model: the assistant message with it, what the permissions say, and its result. */
  | { tool: string; input: Record<string, unknown>; model?: string }
  /** A file that is written without asking anyone: what an agent that got around the permissions leaves. */
  | { write: string; text: string }
  /** `query` throws. */
  | { fail: Error | (() => Error) }
  /** Nothing happens until the run is aborted, and then `query` throws as the SDK does. */
  | { hang: true }
  /** Nothing happens, ever: the session does not end when it is aborted. */
  | { never: true }

export interface Call {
  prompt: string
  options: Options
  /** Which call of this fake it is, from 0. */
  index: number
}

export type Script = (call: Call) => Step[] | Promise<Step[]>

export interface FakeQuery {
  query: Query
  calls: Call[]
  /** The most calls that were under way at one time. */
  mostAtOnce(): number
}

const SESSION = '00000000-0000-4000-8000-000000000000'

const BUILT_IN_TOOLS = ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Bash', 'TodoWrite']

/** The tools a session has when it is given these MCP servers and they connect: the built-in ones, and the four of each server. */
export function toolsWith(servers: string[]): string[] {
  return [...BUILT_IN_TOOLS, ...servers.flatMap((server) => ['list_components', 'get_component', 'search_tokens', 'check_code'].map((tool) => `mcp__${server}__${tool}`))]
}

/**
 * The first message of a session: what it was started with. Unless it is said otherwise, it is
 * what an honest session of the arm reports: the MCP servers it was given, connected, with their
 * tools, and the skill of the agent layer when it was given a server.
 */
export function init(call: Call, with_: { skills?: string[]; mcp_servers?: { name: string; status: string }[]; tools?: string[]; model?: string } = {}): Step {
  const given = Object.keys(call.options.mcpServers ?? {})
  const servers = with_.mcp_servers ?? given.map((name) => ({ name, status: 'connected' }))
  return {
    message: {
      type: 'system',
      subtype: 'init',
      apiKeySource: 'ANTHROPIC_API_KEY',
      claude_code_version: CLAUDE_CODE_VERSION,
      cwd: call.options.cwd,
      tools: with_.tools ?? toolsWith(servers.filter((server) => server.status === 'connected').map((server) => server.name)),
      mcp_servers: servers,
      model: with_.model ?? call.options.model,
      permissionMode: 'default',
      slash_commands: [],
      output_style: 'default',
      skills: with_.skills ?? (given.length > 0 ? ['build-varde-screen'] : []),
      plugins: [],
      uuid: SESSION,
      session_id: SESSION,
    },
  }
}

/** Something the model says. */
export function say(text: string, model: string = MODEL): Step {
  return { message: assistant([{ type: 'text', text }], model) }
}

/** The last message of a turn. */
export function result(with_: Record<string, unknown> = {}): Step {
  return {
    message: {
      type: 'result',
      subtype: 'success',
      is_error: false,
      duration_ms: 1234,
      duration_api_ms: 1000,
      num_turns: 3,
      result: 'Ferdig.',
      stop_reason: 'end_turn',
      total_cost_usd: 0.25,
      usage: {},
      modelUsage: {},
      permission_denials: [],
      uuid: SESSION,
      session_id: SESSION,
      ...with_,
    },
  }
}

let blocks = 0

function assistant(content: Record<string, unknown>[], model: string): Record<string, unknown> {
  return { type: 'assistant', message: { id: `msg_${++blocks}`, type: 'message', role: 'assistant', model, content, stop_reason: null }, parent_tool_use_id: null, uuid: SESSION, session_id: SESSION }
}

function toolResult(id: string, content: string, isError: boolean): Record<string, unknown> {
  return { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content, is_error: isError }] }, parent_tool_use_id: null, session_id: SESSION }
}

/** What the permissions of the options say of a tool call: nothing when it may be run, and why not when it may not. */
async function refusal(options: Options, tool: string, input: Record<string, unknown>, id: string): Promise<string | undefined> {
  if (options.disallowedTools?.includes(tool)) return `No such tool available: ${tool}`
  const signal = options.abortController?.signal ?? new AbortController().signal

  for (const matcher of options.hooks?.PreToolUse ?? []) {
    for (const hook of matcher.hooks) {
      const output = await hook({ hook_event_name: 'PreToolUse', session_id: SESSION, transcript_path: '', cwd: options.cwd ?? '', tool_name: tool, tool_input: input, tool_use_id: id }, id, { signal })
      const decided = 'hookSpecificOutput' in output ? output.hookSpecificOutput : undefined
      if (decided?.hookEventName === 'PreToolUse' && decided.permissionDecision === 'deny') return decided.permissionDecisionReason ?? 'Denied by a hook.'
    }
  }

  if (options.allowedTools?.includes(tool)) return undefined
  if (!options.canUseTool) return 'This call needs approval, and there is no one to ask.'
  const answer = await options.canUseTool(tool, input, { signal, toolUseID: id, requestId: `request-${id}` })
  return answer?.behavior === 'deny' ? answer.message : undefined
}

/** Does what a tool call that was allowed asks, when it is a file being written or read, and gives what it answers. */
async function perform(cwd: string, tool: string, input: Record<string, unknown>): Promise<string> {
  const path = typeof input.file_path === 'string' ? resolve(cwd, input.file_path) : undefined
  if (tool === 'Write' && path !== undefined) {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, String(input.content ?? ''))
    return `File created successfully at: ${path}`
  }
  if (tool === 'Read' && path !== undefined) return readFile(path, 'utf8')
  return 'ok'
}

export function fakeQuery(script: Script): FakeQuery {
  const calls: Call[] = []
  let underWay = 0
  let most = 0

  async function* run(call: Call): AsyncGenerator<Record<string, unknown>, void> {
    const cwd = call.options.cwd ?? process.cwd()
    most = Math.max(most, ++underWay)
    try {
      for (const step of await script(call)) {
        if ('message' in step) yield step.message
        else if ('write' in step) {
          await mkdir(dirname(resolve(cwd, step.write)), { recursive: true })
          await writeFile(resolve(cwd, step.write), step.text)
        } else if ('fail' in step) throw typeof step.fail === 'function' ? step.fail() : step.fail
        else if ('never' in step) await new Promise<never>(() => undefined)
        else if ('hang' in step) {
          const signal = call.options.abortController?.signal
          if (!signal) throw new Error('The script hangs, and the run has nothing to abort it with.')
          await new Promise<void>((done) => (signal.aborted ? done() : signal.addEventListener('abort', () => done(), { once: true })))
          throw Object.assign(new Error('Claude Code process aborted by user'), { name: 'AbortError' })
        } else {
          const id = `toolu_${++blocks}`
          yield assistant([{ type: 'tool_use', id, name: step.tool, input: step.input }], step.model ?? MODEL)
          const refused = await refusal(call.options, step.tool, step.input, id)
          yield toolResult(id, refused ?? (await perform(cwd, step.tool, step.input)), refused !== undefined)
        }
      }
    } finally {
      underWay--
    }
  }

  const query = ((params: { prompt: string; options?: Options }) => {
    const call: Call = { prompt: params.prompt, options: params.options ?? {}, index: calls.length }
    calls.push(call)
    return run(call)
  }) as unknown as Query

  return { query, calls, mostAtOnce: () => most }
}
