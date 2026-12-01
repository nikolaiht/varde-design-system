import { runIn, withoutColours } from '../workspace-files.ts'
import type { ScoringWorkspace } from '../workspace-files.ts'
import { PASS, resultOf } from '../types.ts'
import type { CheckResult } from '../types.ts'

// The build: `pnpm build` in the workspace, which is `nuxt build`. It passes when the command
// ends with the exit code 0, and leaves the application in `.output`.

/**
 * A line Nuxt reports an error on. It writes ` ERROR  …` to a terminal and `[error] …` where the
 * variable `CI` is set, and a build is scored in both places: the finding is the same in each.
 */
const ERROR = /^\s*(?:ERROR|\[error\])\s+(.+)$/
/** An error line that says how long the build took before it failed, which is different every time. */
const TIMED = /\bin \d+(?:\.\d+)?m?s$/

export async function build(workspace: ScoringWorkspace): Promise<CheckResult> {
  const { code, stderr } = await runIn(workspace.dir, 'pnpm', ['build'])
  if (code === 0) return PASS
  const errors = withoutColours(stderr)
    .split('\n')
    .flatMap((line) => {
      const said = ERROR.exec(line.trimEnd())?.[1]
      return said === undefined || TIMED.test(said) ? [] : [said]
    })
  const said = errors.length > 0 ? errors : [`The build ended with the exit code ${code}.`]
  return resultOf(said.map((what) => ({ where: 'nuxt build', what })))
}
