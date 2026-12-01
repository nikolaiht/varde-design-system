import { readFile, realpath } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { McpServerConfig, Options, query, SandboxSettings, SDKMessage, SDKResultMessage, SDKSystemMessage, Settings } from '@anthropic-ai/claude-agent-sdk'
import type { Arm } from '../arms.ts'
import type { Effort, Limits, RunRecord } from '../store.ts'
import type { Task } from '../tasks.ts'
import { armProblems } from './agent-layer.ts'
import { RUNS, toolsOfARun } from './env.ts'
import { REPOSITORY } from './harness.ts'
import { outcomeOf, SYNTHETIC_MODEL } from './outcome.ts'
import { createPermissions, DISALLOWED_TOOLS } from './permissions.ts'
import type { Permissions } from './permissions.ts'
import { promptFor } from './prompt.ts'
import { reachesOutside } from './reach.ts'
import { scrub } from './scrub.ts'

// One run: an agent is started in a workspace with the brief of a task, restricted to what a run
// may do, and what it said and did comes back as a record and as events. Nothing here knows of a
// round, and nothing is stored: `runRound` does that. The SDK's `query` is a parameter, so a test
// passes one that calls nothing. The environment a session is given is in `env.ts`.

/** The function of the SDK that starts an agent. */
export type Query = typeof query

/** The version of the SDK that is installed, from its `package.json`. */
export async function sdkVersion(): Promise<string> {
  const manifest = join(dirname(createRequire(import.meta.url).resolve('@anthropic-ai/claude-agent-sdk')), 'package.json')
  return (JSON.parse(await readFile(manifest, 'utf8')) as { version: string }).version
}

/**
 * The MCP servers of an arm: the ones `.mcp.json` of the workspace names, when the arm has the
 * tools, and none when it does not. They are passed to the SDK, which is told to use no other.
 * Each is loaded before the first turn, so that its tools are there from the start and are not
 * left to be searched for.
 */
async function mcpServersOf(workspace: string, arm: Arm): Promise<Record<string, McpServerConfig>> {
  if (!arm.mcpTools) return {}
  const { mcpServers } = JSON.parse(await readFile(join(workspace, '.mcp.json'), 'utf8')) as { mcpServers: Record<string, McpServerConfig> }
  return Object.fromEntries(Object.entries(mcpServers).map(([name, server]) => [name, { ...server, alwaysLoad: true }]))
}

/** A directory as it is written and as the file system resolves it, which differ when a part of its path is a link. */
async function bothWaysOf(path: string): Promise<string[]> {
  const written = resolve(path)
  return [...new Set([written, await realpath(written).catch(() => written)])]
}

/** Every one of these directories as it is written and as the file system resolves it, each once. */
async function everyWayOf(paths: readonly (string | undefined)[]): Promise<string[]> {
  const ways: string[] = []
  for (const path of paths) if (path !== undefined && path !== '') ways.push(...(await bothWaysOf(path)))
  return [...new Set(ways)]
}

/**
 * The sandbox of the operating system that every `Bash` command of a run is put in, the same in
 * both arms. The permissions decide which commands are run at all. This is what holds if a command
 * that is allowed does something it was not expected to, and a build is such a command: it reads
 * whatever the files an agent wrote import. As we read the options:
 *
 * - it reaches no network;
 * - it writes in three places, all made for the run: the workspace, the home of the run and its
 *   temporary directory. `npm` and `npx` keep a log under the home, and tools put temporary
 *   files in the other;
 * - it reads nothing of the home directory of the one who runs the round, where this repository
 *   with its reference solutions and checks is, and credentials are, and nothing of the directory
 *   the runs are made in, where the workspace of the run beside it is, of the other arm. Out of
 *   those it reads its own workspace, home and temporary directory, the pnpm of the starter, and
 *   the installation of Node and where `pnpm` is, which are often in the home directory;
 * - it has no key in its environment.
 *
 * A session is not started without the sandbox. It binds `Bash` and nothing else: `Read`, `Write`
 * and the other tools are run by Claude Code itself, and are held by the permissions alone.
 */
export async function sandboxOf(workspace: string, env: Record<string, string | undefined>): Promise<SandboxSettings> {
  const ofTheRun = [workspace, env.HOME, env.TMPDIR]
  return {
    enabled: true,
    // A session whose sandbox cannot be started ends in an error, and no command of it is run outside one.
    failIfUnavailable: true,
    // A command in the sandbox is still asked about: the permissions decide every one.
    autoAllowBashIfSandboxed: false,
    // `dangerouslyDisableSandbox` of a `Bash` call is ignored.
    allowUnsandboxedCommands: false,
    // No host is allowed, and one that is not allowed is refused and not asked about.
    network: { allowedDomains: [], strictAllowlist: true },
    filesystem: {
      allowWrite: await everyWayOf(ofTheRun),
      denyRead: await everyWayOf([homedir(), RUNS, REPOSITORY]),
      // What is allowed here is read although it is in something that is denied.
      allowRead: await everyWayOf([...ofTheRun, env.COREPACK_HOME, ...toolsOfARun().read]),
    },
    // The key is taken out of the environment of every command.
    credentials: { envVars: [{ name: 'ANTHROPIC_API_KEY', mode: 'deny' }] },
  }
}

/**
 * The settings of Claude Code a session is given on top of those of the workspace. One: when a
 * request is flagged, the session is not moved to another model to go on with. A run is of the
 * model that was asked for, and one that the model declines is a refusal.
 */
export const SESSION_SETTINGS: Settings = { switchModelsOnFlag: false }

export interface SessionOptions {
  workspace: string
  arm: Arm
  model: string
  /** How hard the model is asked to think. The model decides, when it is not given. */
  effort?: Effort
  limits: Limits
  env: Record<string, string>
  permissions: Permissions
  abortController: AbortController
}

/**
 * The options an agent is started with. They are the same in both arms but for the MCP servers,
 * and for what the permissions allow, which is read from the arm.
 */
export async function sessionOptions(options: SessionOptions): Promise<Options> {
  const { limits, permissions } = options
  return {
    model: options.model,
    ...(options.effort === undefined ? {} : { effort: options.effort }),
    systemPrompt: { type: 'preset', preset: 'claude_code' },
    cwd: options.workspace,
    // The settings, the instructions and the skills of the workspace, and none of the user's.
    settingSources: ['project'],
    strictMcpConfig: true,
    mcpServers: await mcpServersOf(options.workspace, options.arm),
    maxTurns: limits.maxTurns,
    ...(limits.maxCostUsd === undefined ? {} : { maxBudgetUsd: limits.maxCostUsd }),
    abortController: options.abortController,
    env: options.env,
    // No tool is approved ahead of time, and no mode approves any: what needs approval is asked
    // of `canUseTool`, and the hook is asked about every call, also one that needs none.
    allowedTools: [],
    disallowedTools: DISALLOWED_TOOLS,
    permissionMode: 'default',
    canUseTool: permissions.canUseTool,
    hooks: { PreToolUse: [{ hooks: [permissions.hook], onFailure: 'block' }] },
    sandbox: await sandboxOf(options.workspace, options.env),
    settings: SESSION_SETTINGS,
  }
}

export interface Session {
  /** Every message of the session, as the SDK gave it. */
  messages: SDKMessage[]
  /** What `query` threw, when it did. */
  error?: unknown
  /** Whether the session was aborted because its time ran out. */
  timedOut: boolean
  /** Why the harness ended the session itself, when it did: what `watch` said of a message. */
  stopped?: string
  /** Whether the session was told to end, by its time running out or by `watch`, and had not ended when the harness stopped waiting. */
  didNotEnd: boolean
  /** How long it took, on the clock of this machine. */
  elapsedMs: number
}

/** How long a session that was told to end gets to end, before the harness stops waiting for it. */
export const ABORT_GRACE_MS = 60_000

/**
 * Starts an agent and reads its messages to the end. It does not throw when `query` does. With
 * `watch`, every message is shown to it as it comes, and the session is ended at the first one
 * it gives a reason to end at: nothing more is paid for of a session that is known to be no run.
 *
 * A session is told to end when its time runs out, and when `watch` ends it. One that has not
 * ended `graceMs` after it was told to is left: the harness reads no more of it, and whoever
 * waits for the run is free. The process of such a session may still be there.
 */
export async function session(query: Query, prompt: string, options: Options, maxMinutes: number, watch?: (message: SDKMessage) => string | undefined, graceMs: number = ABORT_GRACE_MS): Promise<Session> {
  const messages: SDKMessage[] = []
  const started = performance.now()
  let timedOut = false
  let stopped: string | undefined
  let didNotEnd = false
  let error: unknown
  let threw = false

  const GAVE_UP = Symbol('gave up')
  let giveUp: () => void = () => undefined
  const gaveUp = new Promise<typeof GAVE_UP>((resolve) => (giveUp = () => resolve(GAVE_UP)))
  let grace: ReturnType<typeof setTimeout> | undefined
  /** Tells the session to end, and starts the time it has to do so. */
  const end = (): void => {
    options.abortController?.abort()
    grace ??= setTimeout(giveUp, graceMs)
  }
  const timer = setTimeout(() => {
    timedOut = true
    end()
  }, maxMinutes * 60_000)

  try {
    const reading = query({ prompt, options })[Symbol.asyncIterator]()
    for (;;) {
      const next = reading.next()
      const got = await Promise.race([next, gaveUp])
      if (got === GAVE_UP) {
        didNotEnd = true
        // What it does after this is no one's to read: neither a message nor an error of it.
        next.catch(() => undefined)
        break
      }
      if (got.done === true) break
      messages.push(got.value)
      stopped = watch?.(got.value)
      if (stopped !== undefined) {
        end()
        // The session is closed, and that is waited for no longer than the session is.
        const closed = await Promise.race([reading.return?.(undefined) ?? Promise.resolve(), gaveUp])
        didNotEnd = closed === GAVE_UP
        break
      }
    }
  } catch (caught) {
    threw = true
    error = caught
  } finally {
    clearTimeout(timer)
    clearTimeout(grace)
  }
  return { messages, ...(threw ? { error } : {}), timedOut, ...(stopped === undefined ? {} : { stopped }), didNotEnd, elapsedMs: Math.round(performance.now() - started) }
}

/** What a session reported of itself in its messages. */
export function reportOf(messages: readonly SDKMessage[]) {
  const started = messages.find((message): message is SDKSystemMessage => message.type === 'system' && message.subtype === 'init')
  const result = messages.findLast((message): message is SDKResultMessage => message.type === 'result')
  const models: string[] = []
  const worked: string[] = []
  const toolCalls = new Map<string, string>()
  let modelTurns = 0
  let endedInRefusal = false
  let apiRetries = 0
  let rateLimitWaits = 0
  for (const message of messages) {
    if (message.type === 'system') {
      // A request that failed and is made again after a wait. One that reached the rate limit is counted by itself.
      if (message.subtype === 'api_retry') {
        apiRetries++
        if (message.error === 'rate_limit' || message.error_status === 429) rateLimitWaits++
      }
      // The model declined, and no other model is asked: the run has ended in a refusal, unless a model answers after this.
      if (message.subtype === 'model_refusal_no_fallback') endedInRefusal = true
    }
    if (message.type !== 'assistant') continue
    const { model, content } = message.message
    if (model !== SYNTHETIC_MODEL) {
      modelTurns++
      endedInRefusal = false
      if (!models.includes(model)) models.push(model)
    }
    // A call is counted once, by its id, in however many messages its block is. The model that made one did work.
    for (const block of content) {
      if (block.type !== 'tool_use') continue
      toolCalls.set(block.id, block.name)
      if (model !== SYNTHETIC_MODEL && !worked.includes(model)) worked.push(model)
    }
  }
  return { started, result, models, worked, modelTurns, endedInRefusal, apiRetries, rateLimitWaits, toolCalls: [...toolCalls.values()] }
}

/** What the first message of a session says the session has, as far as an arm is told from it. */
export function reportedBy(started: SDKSystemMessage) {
  return { skills: started.skills, mcpServers: started.mcp_servers.map(({ name, status }) => ({ name, status })), tools: started.tools }
}

export interface RunOnceOptions {
  query: Query
  /** The workspace the agent works in. It is made already, and is not removed. */
  workspace: string
  arm: Arm
  task: Task
  /** The text of the brief of the task. */
  brief: string
  model: string
  /** How hard the model is asked to think: the `effort` option of the SDK. */
  effort?: Effort
  limits: Limits
  /** The environment of the agent, whole: see `createRunEnv`. */
  env: Record<string, string>
  /** How long the session gets to end after it was told to. `ABORT_GRACE_MS`, unless it is given. */
  abortGraceMs?: number
}

export interface Ran {
  record: Omit<RunRecord, 'round' | 'n' | 'attempts' | 'workspaceHash'>
  /** Every message of the run, scrubbed, and a last one that says why when `query` threw or the session was not one of its arm. */
  events: unknown[]
}

/** ISO date of today, no time. */
export const today = (): string => new Date().toISOString().slice(0, 10)

/**
 * Runs one agent on one task, and waits for it to end. It never throws because the run went
 * wrong: a run that could not be made is a run with the outcome `infra_error`.
 *
 * The first message of the session says what the session has. When that is not what its arm is
 * to have, the session is ended there and the run is an `infra_error`: an agent-layer run whose
 * MCP server did not connect in time is not a run of that arm.
 */
export async function runOnce(options: RunOnceOptions): Promise<Ran> {
  const { workspace, arm, task, model, effort, limits, env } = options
  const permissions = createPermissions({ workspace, arm, task: task.id })
  const secrets = { workspace, home: homedir(), key: env.ANTHROPIC_API_KEY ?? '' }

  let wrongArm: string[] = []
  const watch = (message: SDKMessage): string | undefined => {
    if (message.type !== 'system' || message.subtype !== 'init') return undefined
    wrongArm = armProblems(arm, reportedBy(message))
    return wrongArm.length > 0 ? 'arm_mismatch' : undefined
  }

  let ran: Session
  try {
    const abortController = new AbortController()
    ran = await session(options.query, promptFor(options.brief), await sessionOptions({ workspace, arm, model, ...(effort === undefined ? {} : { effort }), limits, env, permissions, abortController }), limits.maxMinutes, watch, options.abortGraceMs)
  } catch (error) {
    // The session could not be started at all: its options could not be put together.
    ran = { messages: [], error, timedOut: false, didNotEnd: false, elapsedMs: 0 }
  }

  const { started, result, models, worked, modelTurns, endedInRefusal, apiRetries, rateLimitWaits, toolCalls } = reportOf(ran.messages)
  const threw = 'error' in ran
  const events: unknown[] = [...ran.messages]
  if (threw) events.push({ type: 'harness', subtype: 'query_threw', message: ran.error instanceof Error ? ran.error.message : String(ran.error) })
  if (wrongArm.length > 0) events.push({ type: 'harness', subtype: 'arm_mismatch', problems: wrongArm })
  if (ran.didNotEnd) events.push({ type: 'harness', subtype: 'did_not_end', message: `The session was told to end, and had not ended ${options.abortGraceMs ?? ABORT_GRACE_MS} ms later. The harness stopped waiting for it.` })

  return {
    record: {
      task: task.id,
      arm: arm.id,
      outcome: outcomeOf({ ...(result === undefined ? {} : { result }), threw, timedOut: ran.timedOut, didNotEnd: ran.didNotEnd, modelRequested: model, modelsReported: models, modelsThatWorked: worked, modelTurns, endedInRefusal, armMismatch: wrongArm.length > 0 }),
      modelRequested: model,
      ...(effort === undefined ? {} : { effort }),
      modelsReported: models,
      modelsThatWorked: worked,
      sdkVersion: await sdkVersion(),
      claudeCodeVersion: started?.claude_code_version ?? '',
      date: today(),
      turns: result?.num_turns ?? 0,
      // What the run says it took, and the clock of this machine when it did not get to say.
      durationMs: Math.round(result?.duration_ms ?? ran.elapsedMs),
      costUsd: result?.total_cost_usd ?? 0,
      apiRetries,
      rateLimitWaits,
      mcpCalls: toolCalls.filter((name) => name.startsWith('mcp__')).length,
      skillCalls: toolCalls.filter((name) => name === 'Skill').length,
      deniedToolCalls: permissions.denied,
      // Read while the workspace is as the run left it, before anything of it is stored.
      reachesOutside: await reachesOutside(workspace, task.id),
    },
    events: events.map((event) => scrub(event, secrets)),
  }
}
