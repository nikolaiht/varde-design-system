import type { Browser } from '@playwright/test'
import { findAxeViolations } from '../../../../packages/vue/e2e/checks.ts'
import type { Task } from '../../tasks.ts'
import { NOT_RENDERED, openPage, routeOf, THEMES } from '../page.ts'
import { resultOf } from '../types.ts'
import type { CheckResult } from '../types.ts'

// Accessibility: the task's screen in every scenario, in the light theme and the dark, must
// render (see `openPage`) and have no axe violation of WCAG A or AA. A page that did not render
// is not the screen: the error page of Nuxt has no violation in the light theme. It is the check the
// components of Varde are held to themselves: `findAxeViolations` of `packages/vue/e2e/checks.ts`,
// which asks axe for the rules tagged with its `WCAG_TAGS` and returns the violations. What axe
// could not decide (its "incomplete" results) is not counted.
//
// This is also where what the screen writes to the console is collected: every scenario is
// loaded here once in each theme and nothing is done to it, so what is collected is the same
// each time the run is scored. It is reported and fails nothing.

export interface A11yOptions {
  browser: Browser
  /** Where the built application is served. */
  origin: string
  task: Task
  /** Where to write a picture of the whole page in the task's first scenario, in the light theme. */
  screenshot?: string
}

export interface A11yResult {
  result: CheckResult
  /** Every error and warning a page wrote to the console, in the order of the scenarios, the themes and the writing. */
  consoleProblems: string[]
}

export async function a11y({ browser, origin, task, screenshot }: A11yOptions): Promise<A11yResult> {
  const findings: CheckResult['findings'] = []
  const consoleProblems: string[] = []
  for (const [index, scenario] of task.scenarios.entries()) {
    for (const theme of THEMES) {
      const shown = `${scenario.id}, ${theme}`
      const opened = await openPage(browser, `${origin}${routeOf(`/${task.id}`, scenario.id)}`, { theme })
      const { page, problems, close } = opened
      try {
        for (const violation of await findAxeViolations(page)) findings.push({ where: `${shown}: ${violation.element}`, what: violation.problem })
        if (screenshot !== undefined && index === 0 && theme === 'light') await page.screenshot({ path: screenshot, fullPage: true })
        // Read last, so an error thrown while axe looked at the page is among them.
        for (const problem of await problems()) findings.push({ where: shown, what: `${NOT_RENDERED}: ${problem}` })
        consoleProblems.push(...opened.consoleProblems())
      } finally {
        await close()
      }
    }
  }
  return { result: resultOf(findings), consoleProblems }
}
