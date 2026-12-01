import type { Browser, Page } from '@playwright/test'
import { ACTION_TIMEOUT, HYDRATION_TIMEOUT, NAVIGATION_TIMEOUT } from './timeouts.ts'

// A page of the served application, opened the same way for every check: a browser context of
// its own, one theme, and loaded until the application has taken over the markup the server sent.
// What went wrong on the way is kept, because a page can fail to show its screen and still look
// like a page: Nuxt answers 200 and swaps in its error page when a screen throws in the browser.
// What the page wrote to the console is kept apart from that: it is reported, and it is not a
// reason to say that the screen did not render.

export type Theme = 'light' | 'dark'

export const THEMES: Theme[] = ['light', 'dark']

export interface OpenPageOptions {
  theme?: Theme
  /** How long an action on the page, such as a click, waits for what it acts on. `ACTION_TIMEOUT`, unless it is given. */
  actionTimeout?: number
  /** How long the application gets to take over the markup. `HYDRATION_TIMEOUT`, unless it is given. */
  hydrationTimeout?: number
}

export interface OpenedPage {
  page: Page
  /**
   * Why the page does not show its screen, as it is now: a status of 400 or more, an application
   * that never took over the markup, every uncaught error, and the error page of the application
   * when that is what it shows. An empty list is a page that shows its screen.
   */
  problems(): Promise<string[]>
  /**
   * Every error and warning the page has written to the console so far, in the order they were
   * written. They say nothing of whether the screen rendered, so they fail no check.
   */
  consoleProblems(): string[]
  close(): Promise<void>
}

/** Where a task's screen is in a scenario: the path and the query, from the origin. */
export function routeOf(route: string, scenario: string): string {
  return `${route}?scenario=${encodeURIComponent(scenario)}`
}

/** What a finding says before a problem of the page: the screen is not what the check was to look at. */
export const NOT_RENDERED = 'The screen did not render as it should'

/** What Nuxt puts on the window, as far as it is read here. */
interface NuxtWindow {
  useNuxtApp?: () => { isHydrating?: boolean; payload?: { error?: { statusCode?: number; status?: number; message?: string } | null } }
}

/**
 * Opens `url` in a context of its own and waits until the page can be used.
 *
 * The theme is `data-theme` on the root element, set when the element is made and so before any
 * script of the page runs, and the colour scheme the system asks for is the same one. Motion is
 * reduced, so nothing is looked at halfway through a transition.
 */
export async function openPage(browser: Browser, url: string, options: OpenPageOptions = {}): Promise<OpenedPage> {
  const { theme = 'light', actionTimeout = ACTION_TIMEOUT, hydrationTimeout = HYDRATION_TIMEOUT } = options
  const context = await browser.newContext({ colorScheme: theme, reducedMotion: 'reduce' })
  context.setDefaultTimeout(actionTimeout)
  context.setDefaultNavigationTimeout(NAVIGATION_TIMEOUT)
  // When this runs the document has no root element yet, so it waits for the parser to make it.
  await context.addInitScript((name) => {
    const observer = new MutationObserver(() => {
      if (document.documentElement === null) return
      document.documentElement.setAttribute('data-theme', name)
      observer.disconnect()
    })
    observer.observe(document, { childList: true })
  }, theme)

  const page = await context.newPage()
  // The port is another every time the application is served, so it is not part of a problem.
  const { origin } = new URL(url)
  const withoutOrigin = (text: string): string => text.replaceAll(origin, '')
  const recorded: string[] = []
  const written: string[] = []
  const record = (problem: string): void => void recorded.push(withoutOrigin(problem))
  page.on('pageerror', (error) => record(`Uncaught error: ${error.message}`))
  // Where Vue says that the markup of the server is not what the browser made, and where it
  // writes an error it caught in a component.
  page.on('console', (message) => {
    const type = message.type()
    if (type === 'error' || type === 'warning') written.push(withoutOrigin(`Console ${type}: ${message.text()}`))
  })

  const response = await page.goto(url)
  const status = response?.status() ?? 0
  if (status >= 400) record(`The server answered ${status}.`)
  try {
    // Nuxt sets this when the application has hydrated. A click before then is on markup nothing listens to.
    await page.waitForFunction(() => (window as unknown as NuxtWindow).useNuxtApp?.().isHydrating === false, undefined, { timeout: hydrationTimeout })
    // What the page reads when it has mounted is on the screen two frames later, and its fonts are loaded.
    await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      await document.fonts.ready
    })
  } catch {
    record('The page did not finish loading: the application never took over the markup the server sent.')
  }

  const problems = async (): Promise<string[]> => {
    // The error the application is handling, which is what `useError()` gives a component. While
    // it has one, Nuxt shows its error page in place of the screen.
    const error = await page.evaluate(() => {
      const failed = (window as unknown as NuxtWindow).useNuxtApp?.().payload?.error
      return failed ? { status: failed.statusCode ?? failed.status, message: failed.message ?? '' } : undefined
    })
    if (error === undefined) return [...recorded]
    return [...recorded, withoutOrigin(`The application shows its error page: ${[error.status, error.message].filter((part) => part !== undefined && part !== '').join(', ')}`)]
  }
  return { page, problems, consoleProblems: () => [...written], close: () => context.close() }
}
