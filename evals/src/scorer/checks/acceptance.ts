import type { Browser } from '@playwright/test'
import { withAssertionTimeout } from '../../tasks.ts'
import type { AcceptanceCheck, Task } from '../../tasks.ts'
import { NOT_RENDERED, openPage, routeOf } from '../page.ts'
import { resultOf } from '../types.ts'
import type { CheckResult, RunScore } from '../types.ts'
import { withoutColours } from '../workspace-files.ts'

// Acceptance: every check of the task, each on a page of its own that has just been loaded in the
// scenario of the check, in the light theme. A check passes when the page rendered (see
// `openPage`) and the check does not throw. What the page wrote to the console decides nothing.

/** How many checks look at a page at the same time. Each has its own page, so they share nothing but the server. */
const AT_ONCE = 4

export interface AcceptanceOptions {
  browser: Browser
  /** Where the built application is served. */
  origin: string
  task: Task
  /** The path of the screen. The task's own page, unless it is given. */
  route?: string
  /**
   * How long an assertion and an action of a check wait, in milliseconds. Left out when a run is
   * scored. It is given to try the checks on a page that is not the screen, where every one of
   * them is to fail and waiting changes nothing.
   */
  timeout?: number
}

export interface AcceptanceResult {
  result: CheckResult
  /** Every check of the task, in the task's order. */
  checks: RunScore['acceptance']
}

/**
 * Why a check failed, without what differs from one time to the next: Playwright ends a message
 * with a log of what it waited for, and says how long it waited.
 */
function reasonOf(error: unknown): string {
  const message = withoutColours(error instanceof Error ? error.message : String(error))
  const [said = ''] = message.split(/\n\s*Call log:/i)
  return said
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('Timeout:'))
    // Playwright says what an assertion was for twice: as the message, and above what it found.
    .filter((line, index, lines) => line !== lines[index - 1])
    .join(' ')
    .replace(/Timeout \d+ms exceeded/, 'Timeout exceeded')
}

/** Runs one check on a page of its own: `undefined` when it passed, and why when it failed. */
async function failureOf(browser: Browser, url: string, check: AcceptanceCheck, timeout: number | undefined): Promise<string | undefined> {
  const { page, problems, close } = await openPage(browser, url, timeout === undefined ? {} : { actionTimeout: timeout })
  try {
    // A page that did not render is not the screen, and a check that passed on it would say nothing of the screen.
    const wrong = await problems()
    if (wrong.length > 0) return `${NOT_RENDERED}: ${wrong.join(' ')}`
    if (timeout === undefined) await check.run(page)
    else await withAssertionTimeout(timeout, () => check.run(page))
    return undefined
  } catch (error) {
    return reasonOf(error)
  } finally {
    await close()
  }
}

export async function acceptance({ browser, origin, task, route = `/${task.id}`, timeout }: AcceptanceOptions): Promise<AcceptanceResult> {
  const failures = new Array<string | undefined>(task.acceptance.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < task.acceptance.length) {
      const index = next++
      const check = task.acceptance[index]!
      failures[index] = await failureOf(browser, `${origin}${routeOf(route, check.scenario)}`, check, timeout)
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))

  return {
    result: resultOf(task.acceptance.flatMap((check, index) => (failures[index] === undefined ? [] : [{ where: check.id, what: failures[index] }]))),
    checks: task.acceptance.map((check, index) => ({ id: check.id, status: failures[index] === undefined ? 'pass' : 'fail' })),
  }
}
