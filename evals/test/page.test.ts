import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { chromium } from '@playwright/test'
import type { Browser } from '@playwright/test'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { openPage } from '../src/scorer/page.ts'

// How a page is opened for a check, and what is said to have gone wrong with it. The pages here
// are a few lines of HTML from a server in this process, each standing for one way an
// application can fail to show its screen, or for one that shows it and writes to the console:
// `useNuxtApp` is what Nuxt puts on the window.

/** A page whose application has taken over, with this script run after it. */
const hydrated = (script = '', error = 'undefined') =>
  `<!doctype html><html lang="nb"><head><title>Side</title><link rel="icon" href="data:,"></head><body><main><h1>Side</h1></main><script>window.useNuxtApp = () => ({ isHydrating: false, payload: { error: ${error} } })</script><script>${script}</script></body></html>`

const PAGES: Record<string, { status?: number; html: string }> = {
  '/ok': { html: hydrated() },
  '/status': { status: 500, html: hydrated() },
  '/throws': { html: hydrated(`throw new Error('Kan ikke lese innstillingen')`) },
  '/never': { html: '<!doctype html><html lang="nb"><head><title>Side</title><link rel="icon" href="data:,"></head><body><main><h1>Side</h1></main></body></html>' },
  '/error-page': { html: hydrated('', `{ statusCode: 500, message: "Cannot read properties of null (reading 'on')" }`) },
  '/console': { html: hydrated(`console.warn('Hydration completed but contains mismatches.'); console.error('Noe gikk galt'); console.log('Dette er ikke et problem')`) },
}

let server: Server
let origin: string
let browser: Browser

beforeAll(async () => {
  server = createServer((request, response) => {
    const page = PAGES[(request.url ?? '').split('?')[0] ?? '']
    response.writeHead(page?.status ?? (page ? 200 : 404), { 'content-type': 'text/html; charset=utf-8' })
    response.end(page?.html ?? '')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  browser = await chromium.launch()
})

afterAll(async () => {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
})

/** Why the page at a path does not show its screen, read when it has been opened. */
async function problemsOf(path: string, hydrationTimeout?: number): Promise<string[]> {
  const opened = await openPage(browser, `${origin}${path}?scenario=default`, hydrationTimeout === undefined ? {} : { hydrationTimeout })
  try {
    return await opened.problems()
  } finally {
    await opened.close()
  }
}

/** What the page at a path wrote to the console as errors and warnings, read when it has been opened. */
async function consoleProblemsOf(path: string): Promise<string[]> {
  const opened = await openPage(browser, `${origin}${path}?scenario=default`)
  try {
    return opened.consoleProblems()
  } finally {
    await opened.close()
  }
}

test('a page that loads and is taken over by its application has no problem', async () => {
  expect(await problemsOf('/ok')).toEqual([])
})

test('a status of 400 or more is a problem, whatever the page then shows', async () => {
  expect(await problemsOf('/status')).toContain('The server answered 500.')
})

test('an uncaught error is a problem', async () => {
  expect(await problemsOf('/throws')).toEqual(['Uncaught error: Kan ikke lese innstillingen'])
})

test('an application that never takes over the markup is a problem, when the time it gets is up', async () => {
  expect(await problemsOf('/never', 300)).toEqual(['The page did not finish loading: the application never took over the markup the server sent.'])
})

test('an application that shows its error page is a problem, though the server answered 200 and nothing was thrown', async () => {
  expect(await problemsOf('/error-page')).toEqual([`The application shows its error page: 500, Cannot read properties of null (reading 'on')`])
})

test('what the page writes to the console as a warning or an error is kept, in order, and what it logs is not', async () => {
  expect(await consoleProblemsOf('/console')).toEqual(['Console warning: Hydration completed but contains mismatches.', 'Console error: Noe gikk galt'])
  expect(await consoleProblemsOf('/ok')).toEqual([])
})

test('what the page writes to the console is no reason to say that it does not show its screen', async () => {
  expect(await problemsOf('/console')).toEqual([])
})

test('an uncaught error is not something written to the console: it is why the screen is not shown', async () => {
  expect(await consoleProblemsOf('/throws')).toEqual([])
})

test('neither a problem nor what was written to the console says which port the page was served on', async () => {
  const opened = await openPage(browser, `${origin}/ok`)
  try {
    await opened.page.evaluate((address) => {
      console.error(`Kunne ikke hente ${address}/api/varsler`)
      setTimeout(() => {
        throw new Error(`Fant ikke ${address}/api/varsler`)
      })
    }, origin)
    await expect.poll(() => opened.problems()).toEqual(['Uncaught error: Fant ikke /api/varsler'])
    expect(opened.consoleProblems()).toEqual(['Console error: Kunne ikke hente /api/varsler'])
  } finally {
    await opened.close()
  }
})

test('the theme is on the root element before any script of the page runs, and the system asks for the same one', async () => {
  for (const theme of ['light', 'dark'] as const) {
    const opened = await openPage(browser, `${origin}/ok`, { theme })
    try {
      expect(await opened.page.evaluate(() => [document.documentElement.dataset.theme, matchMedia('(prefers-color-scheme: dark)').matches])).toEqual([theme, theme === 'dark'])
    } finally {
      await opened.close()
    }
  }
})
