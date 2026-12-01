import { rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ARMS } from '../arms.ts'
import type { Arm, ArmId } from '../arms.ts'
import type { Snapshot } from '../snapshot.ts'
import { modelMatches } from '../store.ts'
import type { ArmPreflight, Effort, Limits, PreflightResult } from '../store.ts'
import { armProblems } from './agent-layer.ts'
import { createRunEnv, runDirectory } from './env.ts'
import { HARNESS, keyOf } from './harness.ts'
import type { Harness } from './harness.ts'
import { createPermissions } from './permissions.ts'
import { PREFLIGHT_PROMPT } from './prompt.ts'
import { reportedBy, reportOf, session, sessionOptions } from './run-once.ts'
import type { Query } from './run-once.ts'
import { scrub } from './scrub.ts'

// Before a round: is each arm what it is said to be? A session is started in a workspace of each
// arm, exactly as a run is, and what it reports of itself is read: its skills, its MCP servers
// and its tools, and whether its instructions hold the section `varde init` writes. The baseline
// must have none of the agent layer, and the other arm all of it. The model that answers has to
// be the one that was asked for, by the rule a run is held to, so that another model is found
// out for the price of one word and not of a round. The answer to the question is the only thing
// a model says that the harness reads, and it decides whether a round may start, never a score.

export interface PreflightOptions {
  query: Query
  snapshot: Snapshot
  model: string
  /** How hard the model is asked to think, as in a run. */
  effort?: Effort
  /** Where the pnpm of a run is: see `preparePnpm`. */
  corepackHome: string
  /** How workspaces are made, when not as the harness makes them. */
  harness?: Pick<Harness, 'createWorkspace'>
}

/**
 * The id the workspace of a preflight is made with. No task has it, so the workspace has the data
 * of none, and its hash is that of the arm alone.
 */
export const PREFLIGHT_TASK = 'preflight'

/** One turn is enough to answer, and a session that has not answered in five minutes is not going to. */
const LIMITS: Limits = { maxTurns: 1, maxMinutes: 5 }

/** Whether an answer says yes or no: `JA` or `NEI`, in any case, with whatever is around the word. `null` when it says neither. */
function yesOrNo(answer: string): boolean | null {
  const word = /\p{L}+/u.exec(answer)?.[0].toUpperCase()
  return word === 'JA' ? true : word === 'NEI' ? false : null
}

/** What is wrong with what a session of an arm reported, one sentence for each thing. */
function problemsOf(arm: Arm, reported: ArmPreflight, model: string): string[] {
  const problems = armProblems(arm, reported)
  const say = (problem: string): void => void problems.push(`The ${arm.id} arm ${problem}`)

  if (reported.instructionsLoaded === null) say('answered neither JA nor NEI when it was asked whether its instructions hold the section «Varde design system».')
  else if (arm.init && !reported.instructionsLoaded) say('says its instructions do not hold the section «Varde design system»: the instructions `varde init` writes were not loaded.')
  else if (!arm.init && reported.instructionsLoaded) say('says its instructions hold the section «Varde design system», which only an arm with the agent layer is to have.')

  const others = reported.models.filter((answered) => !modelMatches(model, answered))
  if (others.length > 0) say(`was answered by ${others.map((other) => `"${other}"`).join(', ')}, and the model that was asked for is "${model}". A run that another model answers is not a run of the eval.`)
  else if (reported.models.length === 0) say(`was answered by no model, so it cannot be told whether "${model}" is the model that answers.`)
  return problems
}

/** Starts a session in a workspace of the arm, made for this and removed again, and reads what it reports. */
async function ask(options: PreflightOptions, arm: Arm, key: string): Promise<{ reported: ArmPreflight; claudeCodeVersion: string; problems: string[] }> {
  const createWorkspace = options.harness?.createWorkspace ?? HARNESS.createWorkspace
  const dir = await runDirectory('varde-evals-preflight-')
  try {
    const workspace = await createWorkspace({ dir: join(dir, 'workspace'), snapshot: options.snapshot, arm: arm.id, task: PREFLIGHT_TASK })
    const env = await createRunEnv({ dir, key, corepackHome: options.corepackHome })
    const permissions = createPermissions({ workspace: workspace.dir, arm, task: PREFLIGHT_TASK })
    const abortController = new AbortController()
    const ran = await session(options.query, PREFLIGHT_PROMPT, await sessionOptions({ workspace: workspace.dir, arm, model: options.model, ...(options.effort === undefined ? {} : { effort: options.effort }), limits: LIMITS, env, permissions, abortController }), LIMITS.maxMinutes)

    const { started, result, models } = reportOf(ran.messages)
    const answer = result?.subtype === 'success' ? result.result : ''
    const said = started === undefined ? { skills: [], mcpServers: [], tools: [] } : reportedBy(started)
    const reported: ArmPreflight = {
      skills: [...said.skills],
      mcpServers: [...said.mcpServers],
      tools: [...said.tools],
      instructionsLoaded: yesOrNo(answer),
      models,
      costUsd: result?.total_cost_usd ?? 0,
      workspaceHash: workspace.hash,
    }

    // A session that did not start has reported nothing, and there is one thing wrong with it: that.
    if ('error' in ran || ran.didNotEnd || started === undefined) {
      const why = 'error' in ran ? (ran.error instanceof Error ? ran.error.message : String(ran.error)) : 'It gave no first message.'
      const said = scrub(why, { workspace: workspace.dir, home: homedir(), key }) as string
      return { reported, claudeCodeVersion: '', problems: [`The session of the ${arm.id} arm could not be started: ${said}`] }
    }
    return { reported, claudeCodeVersion: started.claude_code_version, problems: problemsOf(arm, reported, options.model) }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/**
 * Checks both arms, one after the other. It is an error only when there is no key, or a
 * workspace cannot be made: an arm that is not what it is to be is a result with `ok: false`.
 */
export async function preflight(options: PreflightOptions): Promise<PreflightResult> {
  const key = keyOf(process.env)
  const arms: Partial<Record<ArmId, ArmPreflight>> = {}
  const problems: string[] = []
  let claudeCodeVersion = ''

  for (const arm of Object.values(ARMS)) {
    const asked = await ask(options, arm, key)
    arms[arm.id] = asked.reported
    problems.push(...asked.problems)
    claudeCodeVersion ||= asked.claudeCodeVersion
  }
  return { ok: problems.length === 0, problems, claudeCodeVersion, arms: arms as Record<ArmId, ArmPreflight> }
}
