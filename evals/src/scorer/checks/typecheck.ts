import { isRunFile, runIn, withoutColours } from '../workspace-files.ts'
import type { Ended, ScoringWorkspace } from '../workspace-files.ts'
import { resultOf } from '../types.ts'
import type { CheckResult } from '../types.ts'

// The type check: `pnpm typecheck` in the workspace, which is `nuxt typecheck`. It passes when no
// diagnostic is in a file the run wrote.

/** A diagnostic as the type checker writes it when its output is not a terminal: `pages/smoke.vue(13,41): error TS2345: …`. */
const DIAGNOSTIC = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/

/** `1 file`, `3 files`. */
const counted = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`

/** The result of a type check of a task's run, from how the command ended and what it said. */
export function typecheckResult(task: string, { code, stdout, stderr }: Ended): CheckResult {
  const diagnostics = withoutColours(`${stdout}\n${stderr}`)
    .split('\n')
    .flatMap((line) => {
      const [, file, row, column, id, message] = DIAGNOSTIC.exec(line.trimEnd()) ?? []
      return file === undefined ? [] : [{ file: file.replaceAll('\\', '/'), where: `${file.replaceAll('\\', '/')}:${row}:${column}`, what: `${id}: ${message}` }]
    })
  // A type checker that ended badly and named no place has not checked the run's files.
  if (code !== 0 && diagnostics.length === 0)
    return resultOf([{ where: 'nuxt typecheck', what: 'The type check ended with an error and reported no diagnostic.' }])

  const inTheRun = diagnostics.filter(({ file }) => isRunFile(task, file))
  if (inTheRun.length > 0 || diagnostics.length === 0) return resultOf(inTheRun.map(({ where, what }) => ({ where, what })))
  // What is wrong is in a file the run did not write, so it is not held against the run. It is
  // said in one line, so that whoever reads the score knows the type check did not end well.
  const files = new Set(diagnostics.map(({ file }) => file)).size
  return {
    status: 'pass',
    findings: [{ where: 'nuxt typecheck', what: `The type check ended with an error: ${counted(diagnostics.length, 'diagnostic')} in ${counted(files, 'file')}, none of them a file of the run.` }],
  }
}

export async function typecheck(workspace: ScoringWorkspace): Promise<CheckResult> {
  return typecheckResult(workspace.task, await runIn(workspace.dir, 'pnpm', ['typecheck']))
}
