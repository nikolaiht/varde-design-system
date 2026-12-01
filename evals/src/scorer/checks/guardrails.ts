import { join } from 'node:path'
import { componentsOf, exists, pageOf, runIn } from '../workspace-files.ts'
import type { ScoringWorkspace } from '../workspace-files.ts'
import { NOT_RUN, resultOf } from '../types.ts'
import type { CheckResult } from '../types.ts'

// The guardrails: `varde check` over the run's files, with the `@varde/agent` that is installed in
// the workspace. That is the one of the snapshot the run was made with, so a run is checked
// against the rules, the registry and the tokens of its own round whatever the repository holds now.

/** The command of the installed package, from the workspace. */
const VARDE = 'node_modules/@varde/agent/dist/cli.js'

/** What `varde check --format json` prints, as far as it is read here. */
interface Checked {
  findings: { file: string; line: number; column: number; rule: string; found: string }[]
}

export interface GuardrailsResult {
  result: CheckResult
  /** How many findings each guardrail has, by its name, in the order of the names. */
  findingsByRule: Record<string, number>
}

export async function guardrails(workspace: ScoringWorkspace): Promise<GuardrailsResult> {
  const paths: string[] = []
  for (const path of [pageOf(workspace.task), componentsOf(workspace.task)]) if (await exists(join(workspace.dir, path))) paths.push(path)
  // Nothing was written, so nothing was checked. That is not a pass.
  if (paths.length === 0) return { result: NOT_RUN, findingsByRule: {} }

  const { code, stdout, stderr } = await runIn(workspace.dir, process.execPath, [VARDE, 'check', ...paths, '--format', 'json'])
  let checked: Checked
  try {
    checked = JSON.parse(stdout) as Checked
  } catch (error) {
    throw new Error(`\`varde check\` ended with the exit code ${code} and no result in ${workspace.dir}:\n${stdout}${stderr}`, { cause: error })
  }

  const counts = new Map<string, number>()
  for (const { rule } of checked.findings) counts.set(rule, (counts.get(rule) ?? 0) + 1)
  return {
    result: resultOf(checked.findings.map(({ file, line, column, rule, found }) => ({ where: `${file}:${line}:${column}`, what: `${rule}: ${found}` }))),
    findingsByRule: Object.fromEntries([...counts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
  }
}
