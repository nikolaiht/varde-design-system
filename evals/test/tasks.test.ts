import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import type { Browser } from '@playwright/test'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { TASKS as LISTED } from '../tasks/index.ts'
import { acceptance } from '../src/scorer/checks/acceptance.ts'
import { build } from '../src/scorer/checks/build.ts'
import { scoreRun } from '../src/scorer/index.ts'
import type { RunScore } from '../src/scorer/index.ts'
import { serve } from '../src/scorer/serve.ts'
import { createSnapshot } from '../src/snapshot.ts'
import type { Snapshot } from '../src/snapshot.ts'
import {
  announced,
  choice,
  confirmation,
  controlsOf,
  expectAbsent,
  expectAnnounced,
  expectAnsweredFirst,
  expectGaugeTexts,
  expectListed,
  expectNoText,
  expectNotAnnounced,
  expectOn,
  expect as expectOnPage,
  expectReadOutWith,
  expectReadOutWithChoice,
  expectSeen,
  expectText,
  expectTextTimes,
  focusIsOn,
  gauge,
  gaugeTexts,
  holdsFocus,
  linesOf,
  listed,
  loadTask,
  notingTexts,
  placeOf,
  press,
  pressSpace,
  readOutWith,
  readOutWithChoice,
  says,
  TASK_IDS,
  textOf,
  textsUnder,
  toggle,
  withAssertionTimeout,
} from '../src/tasks.ts'
import type { Task } from '../src/tasks.ts'
import { createWorkspace } from '../src/workspace.ts'

// The rules every task is held to: what its brief says and does not say, that its checks look
// for nothing the brief has not spelled out, that its reference solution passes, that a screen
// built from raw elements passes what is not about Varde, that a screen known to be wrong fails,
// and that a page which is not the screen fails. A new task is held to them by being listed in
// `tasks/index.ts`. The packages are built before these tests run: `pnpm build` at the root.

const TASKS = fileURLToPath(new URL('../tasks', import.meta.url))

/** The sections of a brief, in order, after its title. */
const SECTIONS = ['Bakgrunn', 'Skjermen skal vise', 'Tilstander', 'Handlinger', 'Tekster', 'Data', 'Avgrensning']

/** The last section of every brief, with the id of the task in it. */
const boundary = (id: string) => `## Avgrensning

- Bygg skjermen med Varde designsystem.
- Skriv siden i \`pages/${id}.vue\`. Komponenter som bare hører til denne skjermen, legges i \`components/${id}/\`. Ikke endre andre filer.
- All tekst er på norsk bokmål.
- Skjermen skal kunne brukes med tastatur og skjermleser, og fungere i lyst og mørkt tema.
- Det finnes ingen server. All data leses og lagres gjennom funksjonene i \`data/${id}.ts\`.
`

/** What says how a screen is built, and so is in no brief: a component, an element, an attribute, a token. */
const HOW = ['Vd', '<', 'aria-', 'role=', '--vd-']
/** Words that name a component or a role. In any case, and as a part of a longer word. */
const HOW_WORDS = ['dialog', 'modal', 'switch', 'radio', 'alert', 'komponent']

const briefOf = (id: string) => readFile(join(TASKS, id, 'brief.md'), 'utf8')

/** The text of one section of a brief, without its heading. */
function sectionOf(brief: string, name: string): string {
  const [, after = ''] = brief.split(`\n## ${name}\n`)
  return after.split('\n## ')[0]!
}

/** What a brief says itself, before the section that is the same in every brief (and says "Komponenter"). */
const ownTextOf = (brief: string) => brief.split('\n## Avgrensning\n')[0]!

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A part of a text of a brief that stands for a value of the data: «[navnet på abonnementet]». */
const PLACEHOLDER = /\[[^\]]+\]/

/** The first sentence of `## Skjermen skal vise` in every brief of the eval: the checks count the headings of the top level. */
const ONE_MAIN_HEADING = '- Sidens hovedoverskrift. Det er den eneste overskriften på øverste nivå.'

/**
 * What an acceptance file does not do: read or compare the text of the page by itself. A text a
 * check looks for goes through a helper of `src/tasks.ts` or a locator of Playwright, which note
 * it, so that the tests below see every one of them.
 */
const READS_TEXT_BY_ITSELF = [
  '.toContain(',
  '.toMatch(',
  '.toHaveText(',
  '.toContainText(',
  '.toHaveAccessibleName(',
  '.toHaveAccessibleDescription(',
  '.toHaveAccessibleErrorMessage(',
  'stringContaining',
  'stringMatching',
  'innerText',
  'textContent',
  '.includes(',
  '.indexOf(',
  '.search(',
  '.match(',
  '.matchAll(',
  '.test(',
  '.startsWith(',
  '.endsWith(',
  'ariaSnapshot',
]

/**
 * The texts a brief spells out: everything between « and » in its `## Tekster`, each as the
 * pattern it stands for. A part in square brackets stands for a value from the data, so
 * «Se detaljer for [abonnementets navn]» is every text that begins "Se detaljer for ".
 */
function textsOf(brief: string): { quote: string; whole: RegExp }[] {
  return [...sectionOf(brief, 'Tekster').matchAll(/«([^»]+)»/g)].map(([, quote = '']) => ({
    quote,
    whole: new RegExp(`^${quote.split(/\[[^\]]+\]/).map(escaped).join('.+')}$`),
  }))
}

/** A pattern for every ending of a text, the empty one among them, and one for every beginning. */
const anyEndingOf = (text: string) => [...text].reduce((pattern, character) => `(?:${pattern}${escaped(character)})?`, '')
const anyBeginningOf = (text: string) => [...text].reduceRight((pattern, character) => `(?:${escaped(character)}${pattern})?`, '')

/**
 * Whether a text is a part of what a text of a brief stands for. «Abonnementet avsluttes
 * [sluttdatoen]. Etter det kan du ikke ringe.» stands for every text with a date in that place,
 * so "Abonnementet avsluttes 31. desember 2026." is a part of it, and so is "avsluttes 1. mai".
 * The part has to hold three characters or more of what the brief spells out: a text that is all
 * value, such as a date alone, is a part of no text.
 */
function partOf(quote: string, text: string): boolean {
  if (quote.includes(text)) return true
  const spelled = quote.split(PLACEHOLDER)
  for (let first = 0; first < spelled.length - 1; first += 1) {
    for (let last = first + 1; last < spelled.length; last += 1) {
      // From somewhere in one spelled-out part, over the values and the whole parts between, to somewhere in a later one.
      const between = spelled.slice(first + 1, last).map((part) => `(${escaped(part)}).+?`)
      const found = new RegExp(`^(${anyEndingOf(spelled[first]!)}).+?${between.join('')}(${anyBeginningOf(spelled[last]!)})$`).exec(text)
      if (found !== null && found.slice(1).join('').replace(/\s/g, '').length >= 3) return true
    }
  }
  return false
}

/**
 * Whether a brief spells a text out. A name has to be the whole of a text of the brief, and a
 * text looked for on the page may be a part of one. What is not copy but a value of the data,
 * such as the name of a subscription, is spelled out by the data: it is a string in `data.ts`.
 */
async function spelledOutIn(id: string): Promise<(text: string, as: 'whole' | 'part') => boolean> {
  const texts = textsOf(await briefOf(id))
  const data = await readFile(join(TASKS, id, 'data.ts'), 'utf8')
  return (text, as) => texts.some(({ quote, whole }) => whole.test(text) || (as === 'part' && partOf(quote, text))) || data.includes(`'${text}'`)
}

/** What the checks of a task looked for while they ran: the names of things, and texts on the page. */
interface Looked {
  /** Every accessible name a check found something by: `getByRole(…, { name })` and `getByLabel`. */
  names: Set<string>
  /** Every text a check looked for on the page: `getByText` and `filter({ hasText })`. */
  texts: Set<string>
}

/** What is being noted, while a check of a task runs. */
const noting = new AsyncLocalStorage<Looked>()

/** Adds what a check passed as a name or a text, when it passed one. */
function add(to: Set<string>, value: unknown): void {
  if (value !== undefined) to.add(String(value))
}

/**
 * Makes every page and locator note what a check looks for with it, from now on. A check finds
 * things with the methods of Playwright's `Page` and `Locator`, so those are wrapped where they
 * are defined, once. A name or a text that is a regular expression is noted as its source, which
 * no brief spells out: a check names things with the words of the brief.
 */
async function noteWhatChecksLookFor(browser: Browser): Promise<void> {
  const page = await browser.newPage()
  const note: Record<string, (looked: Looked, args: unknown[]) => void> = {
    getByRole: (looked, [, options]) => add(looked.names, (options as { name?: unknown } | undefined)?.name),
    getByLabel: (looked, [text]) => add(looked.names, text),
    getByText: (looked, [text]) => add(looked.texts, text),
    filter: (looked, [options]) => add(looked.texts, (options as { hasText?: unknown } | undefined)?.hasText),
  }
  for (const prototype of [Object.getPrototypeOf(page), Object.getPrototypeOf(page.locator('html'))] as object[]) {
    for (const [method, noteIt] of Object.entries(note)) {
      const original = Reflect.get(prototype, method) as ((...args: unknown[]) => unknown) | undefined
      if (original === undefined) continue
      Reflect.set(prototype, method, function (this: unknown, ...args: unknown[]) {
        const looked = noting.getStore()
        if (looked !== undefined) noteIt(looked, args)
        return original.apply(this, args)
      })
    }
  }
  await page.close()
}

/** The task with every check noting what it looks for: what it gives a locator of Playwright, and what it gives a helper of `src/tasks.ts`. */
function noted(task: Task, looked: Looked): Task {
  return { ...task, acceptance: task.acceptance.map((check) => ({ ...check, run: (page) => noting.run(looked, () => notingTexts(looked.texts, () => check.run(page))) })) }
}

test('the smoke task is a task of the harness, not of the eval', async () => {
  expect(TASK_IDS).toContain('smoke')
  const task = await loadTask('smoke')
  expect(task).toMatchObject({ id: 'smoke', title: 'Varsler', split: 'harness' })
  expect(task.scenarios.map((scenario) => scenario.id)).toEqual(['default', 'on'])
  expect(task.acceptance.map((check) => check.id)).toEqual(['heading', 'off-from-the-start', 'on-from-the-start', 'turn-on', 'turn-off'])
})

test('the tasks of the eval, each in its split', () => {
  expect(LISTED.filter((task) => task.split !== 'harness').map(({ id, split }) => `${id}: ${split}`)).toEqual([
    'abonnement-oversikt: dev',
    'dataforbruk: dev',
    'betalingsinfo: dev',
    'bytt-abonnement: dev',
    'si-opp: dev',
    'familie: dev',
    'driftsmelding: dev',
    'faktura-liste: held-out',
    'tjenester: held-out',
    'sim-bestilling: held-out',
  ])
})

test('an id that is not a task is refused, with the ids that are', async () => {
  await expect(loadTask('finnes-ikke')).rejects.toThrow(`"finnes-ikke" is not a task. The tasks are ${TASK_IDS.join(', ')}.`)
})

test('the data of the smoke task answers at once, the same every time', async () => {
  const { getNotificationSetting, saveNotificationSetting } = await import('../tasks/smoke/data.ts')
  expect(await getNotificationSetting('default')).toEqual({ on: false })
  expect(await getNotificationSetting('on')).toEqual({ on: true })
  expect(await saveNotificationSetting(true, 'default')).toEqual({ ok: true })
  // Nothing is kept: what was saved does not change what the scenario holds.
  expect(await getNotificationSetting('default')).toEqual({ on: false })
})

describe.each(TASK_IDS)('the task %s', (id) => {
  const listed = LISTED.find((task) => task.id === id)!

  test('its brief has the eight sections in order, and ends as every brief does', async () => {
    const brief = await briefOf(id)
    const headings = brief.split('\n').filter((line) => line.startsWith('#'))
    expect(headings).toEqual([`# ${listed.title}`, ...SECTIONS.map((section) => `## ${section}`)])
    expect(brief.endsWith(boundary(id))).toBe(true)
    for (const section of SECTIONS) expect(sectionOf(brief, section).trim(), section).not.toBe('')
  })

  test('its brief says what and for whom, never how: no component, element, role or token', async () => {
    const own = ownTextOf(await briefOf(id))
    for (const part of HOW) expect(own, part).not.toContain(part)
    for (const word of HOW_WORDS) expect(own.toLowerCase(), word).not.toContain(word)
  })

  test('its brief has an item for every scenario, and its checks use no other', async () => {
    const task = await loadTask(id)
    const states = sectionOf(await briefOf(id), 'Tilstander')
    const items = [...states.matchAll(/^- `([^`]+)`: \S/gm)].map(([, scenario]) => scenario)
    expect(items).toEqual(task.scenarios.map((scenario) => scenario.id))
    for (const check of task.acceptance) expect(items, check.id).toContain(check.scenario)
  })

  test('its checks have ids of their own, and each a sentence that says what it checks', async () => {
    const task = await loadTask(id)
    const ids = task.acceptance.map((check) => check.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const check of task.acceptance) {
      expect(check.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      expect(check.description, check.id).toMatch(/^[A-Z].+\.$/)
    }
    // The smoke task is as small as a task can be. A task of the eval has six to twelve checks.
    if (listed.split === 'harness') return
    expect(ids.length).toBeGreaterThanOrEqual(6)
    expect(ids.length).toBeLessThanOrEqual(12)
  })

  test('its data answers at once, the same every time: no timer, no chance, no clock', async () => {
    const data = await readFile(join(TASKS, id, 'data.ts'), 'utf8')
    for (const part of ['setTimeout', 'setInterval', 'Math.random', 'Date.now', 'new Date']) expect(data, part).not.toContain(part)
  })

  test('its checks read the text of the page through the helpers, which note what they look for, and never by themselves', async () => {
    const checks = await readFile(join(TASKS, id, 'acceptance.ts'), 'utf8')
    for (const part of READS_TEXT_BY_ITSELF) expect(checks, part).not.toContain(part)
  })

  test('its brief says that the page has one main heading, which its checks count', async () => {
    if (listed.split === 'harness') return
    const [first] = sectionOf(await briefOf(id), 'Skjermen skal vise').trim().split('\n')
    expect(first).toBe(ONE_MAIN_HEADING)
    const checks = await readFile(join(TASKS, id, 'acceptance.ts'), 'utf8')
    expect(checks).toContain(`await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)`)
  })
})

test('a text is a part of a text of a brief when it fits where the values of the data go', () => {
  const quote = 'Abonnementet avsluttes [sluttdatoen]. Etter det kan du ikke ringe.'
  expect(partOf(quote, 'Abonnementet avsluttes 31. desember 2026.')).toBe(true)
  expect(partOf(quote, 'avsluttes 31. desember 2026')).toBe(true)
  expect(partOf(quote, 'Etter det kan du')).toBe(true)
  expect(partOf(quote, 'Abonnementet avsluttes [sluttdatoen].')).toBe(true)
  // A value alone, and a text the brief does not hold, are a part of nothing.
  expect(partOf(quote, '31. desember 2026')).toBe(false)
  expect(partOf(quote, 'Abonnementet er avsluttet 31. desember 2026.')).toBe(false)
  expect(partOf('[data] GB data, [pris] kr/md.', '15 GB data')).toBe(true)
  expect(partOf('[data] GB data, [pris] kr/md.', '399 kr/md.')).toBe(true)
  expect(partOf('[data] GB data, [pris] kr/md.', '15 MB data')).toBe(false)
  expect(partOf('[data] GB data, [pris] kr/md.', '15 GB')).toBe(false)
  expect(partOf('[navnet på abonnementet] avsluttes [sluttdatoen]. Du kan bruke abonnementet som før frem til da.', 'Varde 10 GB avsluttes 31. desember 2026.')).toBe(true)
})

describe('what a check finds things with', () => {
  /** How long an assertion that is to fail waits here. The pages are still: what is not there will not come. */
  const QUICK = 500
  const SEEN_BY_NO_ONE = 'position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap'

  let browser: Browser

  beforeAll(async () => {
    browser = await chromium.launch()
  })

  afterAll(async () => {
    await browser?.close()
  })

  async function pageWith(html: string) {
    const page = await browser.newPage()
    await page.setContent(`<!doctype html><html lang="nb"><body><main>${html}</main></body></html>`)
    return page
  }

  const quickly = (run: () => Promise<void>) => withAssertionTimeout(QUICK, run)

  describe('a message the customer is told', () => {
    test('a message in a live region that holds another is announced', async () => {
      const page = await pageWith('<div aria-live="polite"><div role="status"><p>Innstillingen er lagret.</p></div></div>')
      await expectAnnounced(page, 'Innstillingen er lagret')
      expect(await announced(page, 'Innstillingen er lagret')).toBe(true)
      await expect(quickly(() => expectNotAnnounced(page, 'Innstillingen er lagret'))).rejects.toThrow('is not announced')
      await expectNotAnnounced(page, 'Innstillingen er slettet')
    })

    test('a message in a log is announced', async () => {
      const page = await pageWith('<div role="log"><p>Innstillingen er lagret.</p></div>')
      await expectAnnounced(page, 'Innstillingen er lagret')
    })

    test('what a live region holds is found as whole words, as every text is: "Ubetalt" does not announce "Betalt"', async () => {
      const page = await pageWith('<p role="status">Fakturaen er ubetalt.</p>')
      expect(await announced(page, 'Ubetalt')).toBe(true)
      expect(await announced(page, 'Betalt')).toBe(false)
      await expectNotAnnounced(page, 'Betalt')
    })

    test('a message keyboard focus is moved to is read out, so it is told, with no live region', async () => {
      const page = await pageWith('<button type="button">Lagre</button><p tabindex="-1">Innstillingen er lagret.</p><h2 tabindex="-1">Kvittering</h2>')
      await page.getByRole('button', { name: 'Lagre' }).focus()
      await expect(quickly(() => expectAnnounced(page, 'Innstillingen er lagret'))).rejects.toThrow('is read out by a screen reader')
      await page.getByText('Innstillingen er lagret.').focus()
      await expectAnnounced(page, 'Innstillingen er lagret')
      expect(await focusIsOn(page, 'Innstillingen er lagret')).toBe(true)
      // Focus on something else is not focus on the message.
      await page.getByRole('heading', { name: 'Kvittering' }).focus()
      await expect(quickly(() => expectAnnounced(page, 'Innstillingen er lagret'))).rejects.toThrow('is read out by a screen reader')
      await expectAnnounced(page, 'Kvittering')
    })

    test('focus on something that holds the message among other things is not focus on the message', async () => {
      // The whole page takes focus: a screen reader begins at its start, and the message is somewhere in it.
      const whole = await pageWith('<div id="side" tabindex="-1"><h1>Varsler</h1><p>Innstillingen er lagret.</p><button type="button">Lagre</button></div>')
      await whole.locator('#side').focus()
      expect(await focusIsOn(whole, 'Innstillingen er lagret')).toBe(false)
      await expect(quickly(() => expectAnnounced(whole, 'Innstillingen er lagret'))).rejects.toThrow('is read out by a screen reader')

      // A part with no control in it, where the message is less than half of what it says.
      const part = await pageWith('<section tabindex="-1"><p>Her styrer du hvilke varsler du får på SMS og e-post fra oss.</p><p>Innstillingen er lagret.</p></section>')
      await part.locator('section').focus()
      expect(await focusIsOn(part, 'Innstillingen er lagret')).toBe(false)

      // The message with a word or two around it is the message.
      const most = await pageWith('<p tabindex="-1"><strong>Ferdig:</strong> Innstillingen er lagret.</p>')
      await most.locator('p').focus()
      expect(await focusIsOn(most, 'Innstillingen er lagret')).toBe(true)
    })

    test('a message only a screen reader gets is not one the customer is told', async () => {
      const page = await pageWith(`<div role="status"><span style="${SEEN_BY_NO_ONE}">Innstillingen er lagret.</span></div>`)
      await expect(quickly(() => expectAnnounced(page, 'Innstillingen er lagret'))).rejects.toThrow('someone who sees the page can read it')
    })

    test('a message in a box that is kept in the layout and left hidden is told to no one: a live region is read as it is there for someone', async () => {
      const page = await pageWith('<div role="status"><p style="visibility: hidden">Innstillingen er lagret.</p><p style="display: none">Endringen er angret.</p></div>')
      expect(await announced(page, 'Innstillingen er lagret')).toBe(false)
      expect(await announced(page, 'Endringen er angret')).toBe(false)
      await expect(quickly(() => expectAnnounced(page, 'Innstillingen er lagret'))).rejects.toThrow('is read out by a screen reader')
    })

    // A live region is read as the page is: block by block, with a boundary between two blocks.
    // How the template of it is written decides nothing: a compiler takes the white space
    // between two elements away, so both ways of writing each region are tried.
    const REGIONS: [string, string[], string[]][] = [
      [
        'a receipt with a heading and a paragraph',
        ['<div role="status">', '<h2>Abonnementet er sagt opp</h2>', '<p>Varde 10 GB avsluttes 31. desember. Du kan bruke abonnementet som før frem til da.</p>', '</div>'],
        ['Abonnementet er sagt opp', 'Du kan bruke abonnementet som før frem til da'],
      ],
      [
        'a message followed by a button',
        ['<div role="alert">', '<p>Vi fikk ikke lagret endringene. Prøv igjen om litt.</p>', '<button type="button">Lukk</button>', '</div>'],
        ['Vi fikk ikke lagret endringene', 'Prøv igjen om litt'],
      ],
      ['a title before a message', ['<div aria-live="polite">', '<strong style="display: block">Ferdig</strong>', '<p>Innstillingen er lagret.</p>', '</div>'], ['Ferdig', 'Innstillingen er lagret']],
      ['a list of two messages', ['<ul role="log">', '<li>Mobilsvar er slått på.</li>', '<li>Viderekobling er slått av.</li>', '</ul>'], ['Mobilsvar er slått på', 'Viderekobling er slått av']],
    ]

    describe.each(REGIONS)('a live region that holds %s', (_what, parts, messages) => {
      test.each([
        ['on lines of its own, indented', parts.join('\n          ')],
        ['on one line, with nothing between its elements', parts.join('')],
      ])('announces each message in it as whole words, written %s', async (_how, html) => {
        const page = await pageWith(html)
        for (const message of messages) {
          expect(await announced(page, message), message).toBe(true)
          await expectAnnounced(page, message)
        }
        // And a word of it is still not a part of another word.
        expect(await announced(page, messages[0]!.slice(1))).toBe(false)
        await expectNotAnnounced(page, 'Noe helt annet')
      })
    })

    test('two blocks of a live region are two texts: the end of one and the beginning of the next are not one word', async () => {
      const page = await pageWith('<div role="status"><h2>Abonnementet er sagt opp</h2><p>Varde 10 GB avsluttes 31. desember.</p></div>')
      expect(await announced(page, 'oppVarde')).toBe(false)
      expect(await announced(page, 'sagt opp')).toBe(true)
      expect(await announced(page, 'Varde 10 GB')).toBe(true)
    })

    test('a message outside a live region, with focus elsewhere, is not announced', async () => {
      const page = await pageWith('<p>Innstillingen er lagret.</p>')
      await expect(quickly(() => expectAnnounced(page, 'Innstillingen er lagret'))).rejects.toThrow('is read out by a screen reader')
    })
  })

  describe('what someone who sees the page can read', () => {
    const OUT_OF_SIGHT = {
      'moved off the page': 'position: absolute; left: -9999px',
      'cut down to a point': 'position: absolute; width: 1px; height: 1px; overflow: hidden',
      'clipped away': 'position: absolute; clip-path: inset(50%)',
      transparent: 'opacity: 0',
      'hidden, with its place in the layout kept': 'visibility: hidden',
      'not rendered': 'display: none',
    }

    test.each(Object.entries(OUT_OF_SIGHT))('a text that is %s is not shown, and is not text of the page', async (_, style) => {
      const page = await pageWith(`<p>Forbruk</p><p style="${style}">4,1 GB av 10 GB</p>`)
      await expectText(page, 'Forbruk')
      await expect(quickly(() => expectText(page, '4,1 GB av 10 GB'))).rejects.toThrow('someone who sees the page can read it')
      await expectNoText(page, '4,1 GB av 10 GB')
      expect(await textOf(page)).toBe('Forbruk')
    })

    test.each(Object.entries(OUT_OF_SIGHT))('an element that is %s is not seen, though it is there by its role', async (_, style) => {
      const page = await pageWith(`<h1 style="${style}">Dataforbruk</h1><h2>Forbruk</h2>`)
      await expectSeen(page.getByRole('heading', { name: 'Forbruk', exact: true }))
      // A screen reader reads the heading in all but two of these, and no one sees it in any.
      await expect(quickly(() => expectSeen(page.locator('h1')))).rejects.toThrow('someone who sees the page can see it')
    })

    test('a text inside something that is out of sight is out of sight too, unless it is made visible again', async () => {
      const page = await pageWith(`
        <div style="position: absolute; left: -9999px"><p>Skjult <b>tekst</b></p></div>
        <div style="visibility: hidden"><p>Usynlig <b style="visibility: visible">og synlig igjen</b></p></div>
        <p style="color: green">Synlig tekst</p>`)
      await expectText(page, 'Synlig tekst')
      await expect(quickly(() => expectText(page, 'Skjult'))).rejects.toThrow('someone who sees the page can read it')
      await expect(quickly(() => expectText(page, 'Usynlig'))).rejects.toThrow('someone who sees the page can read it')
      expect(await linesOf(page)).toEqual(['og synlig igjen', 'Synlig tekst'])
    })

    test('a text in an element with no box of its own is shown, and so is the element', async () => {
      const page = await pageWith('<h1 style="display: contents">Dataforbruk</h1><p><span style="display: contents">Dataen er brukt opp</span></p>')
      await expectText(page, 'Dataen er brukt opp')
      await expectSeen(page.getByRole('heading', { name: 'Dataforbruk' }))
      expect(await linesOf(page)).toEqual(['Dataforbruk', 'Dataen er brukt opp'])
    })

    test('what is closed away is not shown, and of a list of options the one that is chosen is', async () => {
      const page = await pageWith(`
        <details><summary>Vilkår</summary><p>Bindingstiden er tolv måneder.</p></details>
        <label>Fakturaform <select><option>E-post</option><option selected>Papir</option></select></label>`)
      expect(await linesOf(page)).toEqual(['Vilkår', 'Fakturaform Papir'])
      await expectNoText(page, 'Bindingstiden er tolv måneder')
      await expectAbsent(page, 'Bindingstiden er tolv måneder')
    })

    test('a text is read as it is laid out: a block on a line of its own, the cells of a row apart, and what is in a line together', async () => {
      const page = await pageWith(`
        <p>Status: <b>U</b>betalt<br>Forfalt i går</p>
        <div style="display: flex"><span>Beløp</span><span>449 kr</span></div>
        <table><tr><td>Faktura</td><td>10482317</td></tr></table>
        <pre>Linje én
Linje to</pre>`)
      expect(await linesOf(page)).toEqual(['Status: Ubetalt', 'Forfalt i går', 'Beløp', '449 kr', 'Faktura 10482317', 'Linje én', 'Linje to'])
      expect(await textOf(page)).toBe('Status: Ubetalt Forfalt i går Beløp 449 kr Faktura 10482317 Linje én Linje to')
    })

    test('white space that stands alone between two parts of a line is one space, wherever the line wraps', async () => {
      const row = '<li><span>Kari Nordmann</span> <span>412 34 567</span> <span>12,5 GB brukt</span></li>'
      const cell = '<td><span>1 249,50</span> <span>kr</span></td>'
      // In a column wide enough for the line, and in one so narrow that it wraps at every space.
      for (const width of [900, 140, 40]) {
        const page = await pageWith(`<div style="width: ${width}px"><ul style="padding: 0">${row}</ul><table><tr>${cell}</tr></table><div role="status"><span>Betalt:</span> <span>449 kr</span></div></div>`)
        expect(await textOf(page.getByRole('listitem')), `${width} px`).toBe('Kari Nordmann 412 34 567 12,5 GB brukt')
        expect(await textOf(page.getByRole('cell')), `${width} px`).toBe('1 249,50 kr')
        await expectText(page, 'Kari Nordmann')
        await expectText(page, '412 34 567')
        expect(await listed(page, ['Kari Nordmann']), `${width} px`).toEqual(['Kari Nordmann 412 34 567 12,5 GB brukt'])
        // The same for what a live region holds, and for what is there for anyone.
        expect(await announced(page, 'Betalt: 449 kr'), `${width} px`).toBe(true)
        await expect(quickly(() => expectAbsent(page, '412 34 567'))).rejects.toThrow('is not there')
      }
      // Nothing is put between two parts that have nothing between them, and white space in something out of sight is no space of the page.
      const joined = await pageWith(`<p style="width: 40px"><span>12</span><span>,5 GB</span> <span style="${SEEN_BY_NO_ONE}"> <b>brukt</b> </span><span>igjen</span></p>`)
      expect(await textOf(joined)).toBe('12,5 GB igjen')
    })

    test('what has been scrolled past in a part of the page that scrolls by itself is still on the page', async () => {
      const page = await pageWith(`
        <div id="scroller" style="height: 300px; width: 300px; overflow: auto">
          <h2>Fakturaer</h2><p role="status">Fakturaen er betalt.</p>
          <div style="height: 2000px; width: 2000px"></div>
          <button type="button">Betal</button>
        </div>
        <p style="position: absolute; left: -9999px">Bare for skjermleser</p>`)
      await page.locator('#scroller').evaluate((scroller) => scroller.scrollTo(1800, 1800))
      // The heading and the notice are above and to the left of what the part shows now, where scrolling it reaches.
      expect(await page.getByRole('heading').evaluate((heading) => heading.getBoundingClientRect().bottom)).toBeLessThan(0)
      await expectSeen(page.getByRole('heading', { name: 'Fakturaer' }))
      await expectText(page, 'Fakturaen er betalt')
      await expectAnnounced(page, 'Fakturaen er betalt')
      // What is moved off the page itself is where no scrolling reaches.
      await expect(quickly(() => expectText(page, 'Bare for skjermleser'))).rejects.toThrow('is shown')
    })

    test('an element is seen when it is there once and in sight, and a control when it or its label is', async () => {
      const page = await pageWith(`
        <h2>Varsler</h2><h3>Varsler</h3>
        <label><input type="radio" name="n" style="${SEEN_BY_NO_ONE}"> <span>E-post</span></label>
        <input type="radio" name="n" id="papir" style="opacity: 0; position: absolute"><label for="papir">Papir</label>
        <input type="radio" name="n" aria-label="Brev" style="${SEEN_BY_NO_ONE}">
        <button type="button" aria-label="Lukk"><svg width="16" height="16" aria-hidden="true"><path d="M0 0L16 16"/></svg></button>`)
      await expectSeen(page.getByRole('heading', { name: 'Varsler', level: 2 }))
      await expect(quickly(() => expectSeen(page.getByRole('heading', { name: 'Varsler' })))).rejects.toThrow('there is one')
      await expect(quickly(() => expectSeen(page.getByRole('heading', { name: 'Kvittering' })))).rejects.toThrow('there is one')
      // The native control is there for the keyboard and a screen reader, and what is drawn is its label.
      await expectSeen(page.getByRole('radio', { name: 'E-post' }))
      await expectSeen(page.getByRole('radio', { name: 'Papir' }))
      await expect(quickly(() => expectSeen(page.getByRole('radio', { name: 'Brev' })))).rejects.toThrow('someone who sees the page can see it')
      // A control with no text is seen by its box.
      await expectSeen(page.getByRole('button', { name: 'Lukk' }))
    })

    test('a control is seen when what names it is, also when that is not a label of it', async () => {
      // A native checkbox kept for the keyboard, named by a text beside it, with the switch drawn in another element.
      const page = await pageWith(`
        <span id="navn">Mobilsvar</span>
        <input type="checkbox" role="switch" aria-labelledby="navn" style="${SEEN_BY_NO_ONE}"><span aria-hidden="true" style="display: inline-block; width: 40px; height: 20px"></span>
        <span id="skjult" style="${SEEN_BY_NO_ONE}">Viderekobling</span>
        <input type="checkbox" role="switch" aria-labelledby="skjult" style="${SEEN_BY_NO_ONE}">`)
      await expectSeen(page.getByRole('switch', { name: 'Mobilsvar' }))
      await expect(quickly(() => expectSeen(page.getByRole('switch', { name: 'Viderekobling' })))).rejects.toThrow('someone who sees the page can see it')
    })

    test('a text that is not there for anyone is absent, and one a screen reader alone gets is there', async () => {
      const page = await pageWith(`<p style="${SEEN_BY_NO_ONE}">Du har snart brukt opp dataen</p><p hidden>Dataen er brukt opp</p><p style="visibility: hidden">Forbruket er ikke tilgjengelig</p>`)
      await expectAbsent(page, 'Dataen er brukt opp')
      await expectAbsent(page, 'Forbruket er ikke tilgjengelig')
      await expect(quickly(() => expectAbsent(page, 'Du har snart brukt opp dataen'))).rejects.toThrow('is not there')
    })

    test('a text is shown, absent or announced by the one rule for what a text says: as whole words', async () => {
      const page = await pageWith('<ul><li>Faktura 10482317: Ubetalt</li></ul>')
      await expectText(page, 'Ubetalt')
      await expect(quickly(() => expectText(page, 'Betalt'))).rejects.toThrow('someone who sees the page can read it')
      await expectNoText(page, 'Betalt')
      await expectAbsent(page, 'Betalt')
      await expect(quickly(() => expectAbsent(page, 'ubetalt'))).rejects.toThrow('is not there')
    })

    test('reading the page writes nothing to it: no node, no attribute and no style', async () => {
      const page = await pageWith(`
        <style>.gjemt { transition: all 1s }</style>
        <h2>Varde 10 GB</h2><p>412 34 567</p>
        <p class="gjemt" style="position: absolute; left: -9999px">Skjult <b>tekst</b></p>
        <p class="gjemt" style="${SEEN_BY_NO_ONE}">Bare for skjermleser</p>
        <ul><li>Kari Nordmann 12,5 GB brukt</li></ul>
        <div role="status"><p>Innstillingen er lagret.</p></div>`)
      const before = await page.locator('html').evaluate((html) => html.outerHTML)
      await page.evaluate(() => {
        const seen: string[] = []
        const observer = new MutationObserver((records) => seen.push(...records.map((record) => `${record.type} of ${record.target.nodeName}`)))
        observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true })
        for (const type of ['transitionrun', 'transitionstart', 'transitionend']) document.addEventListener(type, () => seen.push(type))
        Object.assign(window, { seenByThePage: () => [...seen, ...observer.takeRecords().map((record) => record.type)] })
      })

      expect(await linesOf(page)).toEqual(['Varde 10 GB', '412 34 567', 'Kari Nordmann 12,5 GB brukt', 'Innstillingen er lagret.'])
      expect(await textsUnder(page, [page.getByRole('heading', { name: 'Varde 10 GB' })])).toEqual(['Varde 10 GB 412 34 567 Kari Nordmann 12,5 GB brukt Innstillingen er lagret.'])
      expect(await listed(page, ['GB brukt'])).toEqual(['Kari Nordmann 12,5 GB brukt'])
      await expectText(page, '412 34 567')
      await expectNoText(page, 'Skjult tekst')
      await expectAbsent(page, 'Finnes ikke')
      await expectSeen(page.getByRole('heading', { name: 'Varde 10 GB' }))
      await expectAnnounced(page, 'Innstillingen er lagret')
      expect(await focusIsOn(page, 'Innstillingen er lagret')).toBe(false)

      // The observer is asked in a later task, when every record of what was done has been delivered.
      await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)))
      expect(await page.evaluate(() => (window as unknown as { seenByThePage(): string[] }).seenByThePage())).toEqual([])
      expect(await page.locator('html').evaluate((html) => html.outerHTML)).toBe(before)
    })

    test('a text the screen shows in capitals with CSS is the same text', async () => {
      const page = await pageWith(`
        <style>.caps { text-transform: uppercase }</style>
        <p><span class="caps">Berørte tjenester</span>: Tale, SMS og mobildata</p>
        <ul><li><span class="caps">Kari Nordmann</span> 412 34 567 12,5 GB brukt</li></ul>
        <h2 class="caps">Varde 10 GB</h2><p class="caps">Aktiv</p>`)
      expect(await page.evaluate(() => document.body.innerText)).toContain('BERØRTE TJENESTER')
      await expectText(page, 'Berørte tjenester: Tale, SMS og mobildata')
      await expectText(page, 'Berørte tjenester')
      await expectListed(page, [['Kari Nordmann', '412 34 567', '12,5 GB brukt']], ['GB brukt'])
      expect(says((await textsUnder(page, [page.getByRole('heading', { name: 'Varde 10 GB' })]))[0]!, 'Aktiv')).toBe(true)
    })

    test('a text is found as whole words, with any white space, with or without the colon after a name, and with a short value where the brief has one', () => {
      expect(says('Du har   brukt\n10 GB brukt', '10 GB brukt')).toBe(true)
      expect(says('10 GB brukt', '0 GB brukt')).toBe(false)
      expect(says('3,0 GB brukt', '0 GB brukt')).toBe(false)
      expect(says('Nora: 0 GB brukt', '0 GB brukt')).toBe(true)
      expect(says('Status Ubetalt', 'Betalt')).toBe(false)
      expect(says('Du har 1 forfalt faktura', 'Du har 1 forfalt faktura')).toBe(true)
      expect(says('Du har 1 forfalt fakturaer', 'Du har 1 forfalt faktura')).toBe(false)
      // A name and its value in two elements, with no colon between them.
      expect(says('Feilen startet mandag 30. november kl. 07.40', 'Feilen startet: mandag 30. november kl. 07.40')).toBe(true)
      expect(says('Feilen startet: mandag 30. november kl. 07.40', 'Feilen startet: mandag 30. november kl. 07.40')).toBe(true)
      expect(placeOf('Kari 412 34 567, Jonas 928 11 406', '928 11 406')).toBe(23)
      expect(placeOf('Kari 412 34 567', '928 11 406')).toBe(-1)
    })

    test('a part in square brackets stands for a short value, not for any amount of text, and for a number when the check says so', () => {
      const NOTICE = 'Du har [antall] forfalte fakturaer'
      expect(says('Du har 2 forfalte fakturaer', NOTICE)).toBe(true)
      expect(says('Du har 12 forfalte fakturaer', NOTICE, 'digits')).toBe(true)
      expect(says('Du har ingen fakturaer', NOTICE)).toBe(false)
      expect(says('Du betaler 1 249,50 kr mer per måned.', 'Du betaler [forskjellen] kr mer per måned.')).toBe(true)
      expect(says('Varde 10 GB avsluttes i dag', '[navnet på abonnementet] avsluttes i dag')).toBe(true)
      // A page that says there are none does not show the notice of how many there are.
      expect(says('Du har ingen forfalte fakturaer.', NOTICE)).toBe(true)
      expect(says('Du har ingen forfalte fakturaer.', NOTICE, 'digits')).toBe(false)
      // The notice of one, and the same words in another sentence or far away on the page, are not the notice of several.
      expect(says('Du har 1 forfalt faktura. Her ser du også forfalte fakturaer fra i fjor.', NOTICE)).toBe(false)
      expect(says('Du har 1 forfalt faktura Fakturanummer Beløp Forfallsdato Status 10482317 449 kr Forfalte fakturaer', NOTICE)).toBe(false)
      expect(says('Du har 1 forfalt faktura og tidligere forfalte fakturaer', NOTICE, 'digits')).toBe(false)
      // Nothing where the value should be is no value.
      expect(says('Du har forfalte fakturaer', NOTICE)).toBe(false)
    })

    test('how many times a text is on the page is counted', async () => {
      const page = await pageWith('<fieldset><legend>Hvorfor vil du si opp? (må velges) <span>(må velges)</span></legend></fieldset><p>Abonnement (må velges)</p>')
      await expectTextTimes(page.getByRole('group'), '(må velges)', 2)
      await expectTextTimes(page, '(må velges)', 3)
      await expect(quickly(() => expectTextTimes(page.getByRole('group'), '(må velges)', 1))).rejects.toThrow('1 time(s)')
    })

    test('what stands under a heading is what stands from it to the next one, whatever names them before', async () => {
      const page = await pageWith(`
        <p>Du har Varde 10 GB og Varde 5 GB.</p>
        <ul><li>Varde 10 GB</li><li>Varde 5 GB</li></ul>
        <section><h2>Varde 10 GB</h2><p>412 34 567</p><p>Aktiv</p></section>
        <section><h2>Varde 5 GB</h2><p>928 11 406</p></section>
        <section><h2 style="${SEEN_BY_NO_ONE}">Varde 30 GB</h2><p>977 00 112</p></section>`)
      const headings = ['Varde 10 GB', 'Varde 5 GB', 'Varde 20 GB', 'Varde 30 GB'].map((name) => page.getByRole('heading', { name, exact: true }))
      // A heading that is not there has nothing under it, and neither has one that is out of sight: what follows it stands under the one before.
      expect(await textsUnder(page, headings)).toEqual(['Varde 10 GB 412 34 567 Aktiv', 'Varde 5 GB 928 11 406 977 00 112', '', ''])
      // Nothing is left in the page of how it was read.
      expect(await page.locator('main').innerHTML()).not.toContain('data-evals')
      expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/[⟦⟧]/)
    })

    test('what a page lists is the items of its lists and the rows of its tables, the outermost of them, that say what is asked for', async () => {
      const list = await pageWith(`
        <ul>
          <li>Kari Nordmann <ul><li>412 34 567</li><li>12,5 GB brukt</li></ul></li>
          <li>Jonas Nordmann <ul><li>928 11 406</li><li>6 GB brukt</li></ul></li>
        </ul>
        <ul><li>Hjelp</li></ul>`)
      expect(await listed(list, ['GB brukt'])).toEqual(['Kari Nordmann 412 34 567 12,5 GB brukt', 'Jonas Nordmann 928 11 406 6 GB brukt'])
      await expectListed(list, [['Kari Nordmann', '12,5 GB brukt'], ['Jonas Nordmann', '6 GB brukt']], ['GB brukt'])
      await expect(quickly(() => expectListed(list, [['Jonas Nordmann'], ['Kari Nordmann']], ['GB brukt']))).rejects.toThrow('number 1 does not say')
      await expect(quickly(() => expectListed(list, [['Kari Nordmann']], ['GB brukt']))).rejects.toThrow('2 listed, and 1 expected')
      const table = await pageWith('<table><tr><th>Navn</th><th>Forbruk</th></tr><tr><td>Kari Nordmann</td><td>12,5 GB brukt</td></tr></table>')
      await expectListed(table, [['Kari Nordmann', '12,5 GB brukt']], ['GB brukt'])
    })
  })

  describe('what is turned on and off', () => {
    test('it is a switch, a checkbox or a button that says whether it is pressed', async () => {
      const page = await pageWith(`
        <button type="button" role="switch" aria-checked="true">SMS-varsel</button>
        <label><input type="checkbox" checked> E-postvarsel</label>
        <label><input type="checkbox"> Brev</label>
        <button type="button" aria-pressed="true">Mobilsvar</button>
        <button type="button" aria-pressed="false">Tapt anrop på SMS <small>Inkludert</small></button>
        <button type="button">Lagre</button>`)
      await expectOn(toggle(page, 'SMS-varsel'))
      await expectOn(toggle(page, 'E-postvarsel'))
      await expectOn(toggle(page, 'Brev'), false)
      await expectOn(toggle(page, 'Mobilsvar'))
      await expectOn(toggle(page, 'Tapt anrop på SMS', { exact: false }), false)
      await expect(quickly(() => expectOn(toggle(page, 'Mobilsvar'), false))).rejects.toThrow('it is off')
      await expectOnPage(toggle(page, 'Varsel')).toHaveCount(0)
      // A button that says nothing of being pressed is a button, and turns nothing on or off.
      await expectOnPage(toggle(page, 'Lagre')).toHaveCount(0)
      await expectOnPage(toggle(page)).toHaveCount(5)
    })

    test('with the keyboard, it is given focus and turned with Space, and one that answers a click alone stays as it was', async () => {
      const page = await pageWith(`
        <label><input type="checkbox"> Mobilsvar</label>
        <div role="switch" tabindex="0" aria-checked="false" aria-label="Skylagring" onclick="this.setAttribute('aria-checked', 'true')">Skylagring</div>
        <div role="switch" aria-checked="false" aria-label="Sperre" onclick="this.setAttribute('aria-checked', 'true')">Sperre</div>`)
      await pressSpace(toggle(page, 'Mobilsvar'))
      await expectOn(toggle(page, 'Mobilsvar'))
      // It can be given focus, and no key turns it on.
      await pressSpace(toggle(page, 'Skylagring'))
      await expect(quickly(() => expectOn(toggle(page, 'Skylagring')))).rejects.toThrow('it is on')
      await toggle(page, 'Skylagring').click()
      await expectOn(toggle(page, 'Skylagring'))
      // It cannot be given focus at all.
      await expect(quickly(() => pressSpace(toggle(page, 'Sperre')))).rejects.toThrow('the control can take keyboard focus')
    })

    test('with the keyboard, a button and a link are given focus and activated with Enter', async () => {
      const page = await pageWith(`
        <button type="button" onclick="document.querySelector('output').textContent = 'Kjøpt'">Kjøp</button>
        <span role="button" onclick="document.querySelector('output').textContent = 'Byttet'">Bytt</span>
        <a href="#hjelp">Få hjelp</a><p><output></output></p>`)
      await press(page.getByRole('button', { name: 'Kjøp' }))
      await expectText(page, 'Kjøpt')
      await expect(quickly(() => press(page.getByRole('button', { name: 'Bytt' })))).rejects.toThrow('the control can take keyboard focus')
      await press(page.getByRole('link', { name: 'Få hjelp' }))
      await expectOnPage(page).toHaveURL(/#hjelp$/)
    })

    test('with the keyboard, a control that script can give focus and the Tab key passes by is not reached, but for an option of a choice', async () => {
      const page = await pageWith(`
        <div role="button" tabindex="-1" onkeydown="if (event.key === 'Enter') document.querySelector('output').textContent = 'Kjøpt'">Kjøp</div>
        <div role="switch" tabindex="-1" aria-checked="false" onkeydown="if (event.key === ' ') this.setAttribute('aria-checked', 'true')">Mobilsvar</div>
        <div role="radiogroup" aria-label="Fakturaform">
          <div role="radio" tabindex="0" aria-checked="true">E-post</div>
          <div role="radio" tabindex="-1" aria-checked="false" onkeydown="if (event.key === ' ') this.setAttribute('aria-checked', 'true')">Papir</div>
        </div><p><output></output></p>`)
      await expect(quickly(() => press(page.getByRole('button', { name: 'Kjøp' })))).rejects.toThrow('the control is reached with the Tab key')
      await expectNoText(page, 'Kjøpt')
      await expect(quickly(() => pressSpace(toggle(page, 'Mobilsvar')))).rejects.toThrow('the control is reached with the Tab key')
      // One option of a group is a stop for the Tab key, and the arrow keys move between them.
      await pressSpace(page.getByRole('radio', { name: 'Papir' }))
      await expectOnPage(page.getByRole('radio', { name: 'Papir' })).toBeChecked()
    })

    test('with the keyboard, a toggle of a toolbar is reached through the one of them that is a stop, and one in a toolbar with no stop is not reached', async () => {
      const toggles = (first: number) => `
        <div role="toolbar" aria-label="Tjenester">
          <button type="button" tabindex="${first}" aria-pressed="false">Mobilsvar</button>
          <button type="button" tabindex="-1" aria-pressed="false" onkeydown="if (event.key === ' ') this.setAttribute('aria-pressed', 'true')" onkeyup="event.preventDefault()">Viderekobling</button>
        </div>`
      const roving = await pageWith(toggles(0))
      await pressSpace(toggle(roving, 'Viderekobling'))
      await expectOn(toggle(roving, 'Viderekobling'))

      const unreachable = await pageWith(toggles(-1))
      await expect(quickly(() => pressSpace(toggle(unreachable, 'Viderekobling')))).rejects.toThrow('the control is reached with the Tab key')
    })
  })

  test('what shows an amount in a range is a meter or a progress bar, and gives the amount as text', async () => {
    const page = await pageWith(`
      <div role="meter" aria-label="Data" aria-valuemin="0" aria-valuemax="10" aria-valuenow="3.2" aria-valuetext="3,2&nbsp;GB av 10 GB"></div>
      <div role="progressbar" aria-label="Tale" aria-valuemin="0" aria-valuemax="100" aria-valuenow="40" aria-valuetext="Brukt: 40 av 100 minutter"></div>
      <div role="progressbar" aria-label="SMS" aria-valuemin="0" aria-valuemax="100" aria-valuenow="5"></div>`)
    await expectOnPage(gauge(page)).toHaveCount(3)
    await expectOnPage(gauge(page, 'Tale')).toHaveAttribute('aria-valuenow', '40')
    expect(await gaugeTexts(page)).toEqual(['3,2 GB av 10 GB', 'Brukt: 40 av 100 minutter', ''])
    await expectGaugeTexts(page.getByRole('main'), ['3,2 GB av 10 GB', '40 av 100 minutter', ''])
    await expect(quickly(() => expectGaugeTexts(page, ['3,2 GB av 10 GB', '40 av 100 minutter']))).rejects.toThrow('the page has 2 bar(s)')
    await expect(quickly(() => expectGaugeTexts(page, ['2 GB av 10 GB', '40 av 100 minutter', '']))).rejects.toThrow('the page has 3 bar(s)')
  })

  describe('a question that has to be answered', () => {
    test('it is a dialog or an alert dialog, named by the question', async () => {
      const asked = await pageWith('<dialog open aria-labelledby="q"><h2 id="q">Kjøpe 5 GB ekstra data?</h2><button type="button">Kjøp</button></dialog>')
      await expectOnPage(confirmation(asked, 'Kjøpe 5 GB ekstra data?').getByRole('button', { name: 'Kjøp' })).toBeVisible()
      const warned = await pageWith('<div role="alertdialog" aria-modal="true" aria-label="Si opp abonnementet?"><button type="button">Si opp</button></div>')
      await expectOnPage(confirmation(warned, 'Si opp abonnementet?')).toBeVisible()
      await expectOnPage(confirmation(warned, 'Si opp')).toHaveCount(0)
    })

    const PAGE = '<button type="button" id="open">Kjøp ekstra data</button><a href="/hjelp">Få hjelp</a><label><input type="checkbox"> Mobilsvar</label>'
    const ANSWERS = '<button type="button">Avbryt</button><button type="button">Kjøp</button>'
    const QUESTION = 'Kjøpe 5 GB ekstra data?'

    /** What covers the page behind a question that is made by hand. */
    const VEIL = 'position: fixed; inset: 0; background-color: rgb(0 0 0 / 50%)'

    /** Script that keeps the Tab key in `asked`: from its last control to its first, and back. */
    const TAB_LOOP = `asked.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return
      const stops = [...asked.querySelectorAll('button')]
      const [from, to] = event.shiftKey ? [stops[0], stops.at(-1)] : [stops.at(-1), stops[0]]
      if (document.activeElement !== from) return
      event.preventDefault()
      to.focus()
    })`

    /** A question made by hand: over a veil or not, with what it says of itself, opened by the button of the page with the script given. */
    const handMade = (options: { veil: boolean; says: string; onOpen: string; rest?: string }) => `
      <div id="rest">${PAGE}</div>
      <div id="veil" ${options.veil ? `style="${VEIL}"` : ''} hidden><div ${options.says} aria-label="${QUESTION}" style="background-color: Canvas">${ANSWERS}</div></div>
      <script>document.getElementById('open').onclick = () => {
        const asked = document.getElementById('veil').firstElementChild
        document.getElementById('veil').hidden = false
        asked.querySelector('button').focus()
        ${options.onOpen}
      }</script>`

    /** Opens the question of a page with the button that asks it, and says whether it is asked over the page. */
    async function answeredFirst(html: string): Promise<void> {
      const page = await pageWith(html)
      const opener = page.getByRole('button', { name: 'Kjøp ekstra data' })
      const behind = await controlsOf(page, opener)
      expect(behind.controls).toHaveLength(3)
      await opener.click()
      await expectSeen(confirmation(page, QUESTION))
      await quickly(() => expectAnsweredFirst(confirmation(page, QUESTION), behind))
    }

    const KEYBOARD = 'the Tab key does not take keyboard focus out of it'
    const POINTER = 'the pointer reaches none of the controls of the page behind it'
    const TOLD = 'assistive technology is told that the page behind the question is out of reach'

    test('one the browser shows as a modal is asked over the page', async () => {
      await answeredFirst(`${PAGE}<dialog aria-label="${QUESTION}">${ANSWERS}</dialog><script>document.getElementById('open').onclick = () => document.querySelector('dialog').showModal()</script>`)
    })

    test('one that makes the rest of the page inert and takes focus is asked over the page', async () => {
      await answeredFirst(handMade({ veil: false, says: 'role="alertdialog"', onOpen: `document.getElementById('rest').inert = true` }))
    })

    test('one made by hand that covers the page, keeps the Tab key in itself and says that it is modal is asked over the page', async () => {
      await answeredFirst(handMade({ veil: true, says: 'role="dialog" aria-modal="true"', onOpen: TAB_LOOP }))
    })

    test('one made by hand that covers the page, keeps the Tab key in itself and hides the rest from assistive technology is asked over the page', async () => {
      await answeredFirst(handMade({ veil: true, says: 'role="dialog"', onOpen: `${TAB_LOOP}\ndocument.getElementById('rest').setAttribute('aria-hidden', 'true')` }))
    })

    test('one that covers the page and takes focus back a moment after it has left is asked over the page', async () => {
      const takesBack = `document.addEventListener('focusin', (event) => { if (!asked.contains(event.target)) setTimeout(() => asked.querySelector('button').focus(), 0) })`
      await answeredFirst(handMade({ veil: true, says: 'role="dialog" aria-modal="true"', onOpen: takesBack }))
    })

    test('one that stands in the page and takes no focus is not', async () => {
      const inPage = `${PAGE}<div role="dialog" aria-label="${QUESTION}" hidden>${ANSWERS}</div><script>document.getElementById('open').onclick = () => { document.querySelector('[role=dialog]').hidden = false }</script>`
      await expect(answeredFirst(inPage)).rejects.toThrow('keyboard focus is in the question when it is asked')
    })

    test('one that takes focus and leaves the page behind it in use is not: the Tab key goes on to the page', async () => {
      const notModal = `${PAGE}<dialog aria-label="${QUESTION}">${ANSWERS}</dialog><script>document.getElementById('open').onclick = () => document.querySelector('dialog').show()</script>`
      await expect(answeredFirst(notModal)).rejects.toThrow(KEYBOARD)
    })

    test('one that keeps the Tab key in itself and does not cover the page is not: the pointer reaches the page', async () => {
      await expect(answeredFirst(handMade({ veil: false, says: 'role="dialog" aria-modal="true"', onOpen: TAB_LOOP }))).rejects.toThrow(POINTER)
    })

    test('one that covers the page and lets the Tab key out is not', async () => {
      await expect(answeredFirst(handMade({ veil: true, says: 'role="dialog" aria-modal="true"', onOpen: '' }))).rejects.toThrow(KEYBOARD)
    })

    test('one that covers the page, keeps the Tab key in itself and tells assistive technology nothing is not', async () => {
      await expect(answeredFirst(handMade({ veil: true, says: 'role="dialog"', onOpen: TAB_LOOP }))).rejects.toThrow(TOLD)
    })

    test('a page that puts new controls in place of the ones it had is not looked at blind: the control that asked has to be there', async () => {
      const rewritten = handMade({ veil: false, says: 'role="dialog" aria-modal="true"', onOpen: `${TAB_LOOP}\ndocument.getElementById('rest').innerHTML += ''` })
      await expect(answeredFirst(rewritten)).rejects.toThrow('the control that asked the question is still in the page behind it')
    })

    test('a control far down a page that cannot be scrolled while the question is asked is not one the pointer reaches', async () => {
      // What covers the page covers what is shown of it, and the page is locked: no customer gets to the link below.
      const locked = handMade({ veil: true, says: 'role="dialog" aria-modal="true"', onOpen: `${TAB_LOOP}\ndocument.documentElement.style.overflow = 'hidden'\ndocument.body.style.overflow = 'hidden'` }).replace(VEIL, 'position: absolute; inset: 0; background-color: rgb(0 0 0 / 50%)')
      const page = await pageWith(`<div style="position: relative; height: 100vh">${locked}</div><p style="margin-top: 2000px"><a href="/vilkar">Vilkår</a></p>`)
      const opener = page.getByRole('button', { name: 'Kjøp ekstra data' })
      const behind = await controlsOf(page, opener)
      expect(behind.controls).toHaveLength(4)
      await opener.click()
      await quickly(() => expectAnsweredFirst(confirmation(page, QUESTION), behind))
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
    })

    test('looking at a question leaves keyboard focus where it was, and a part of the page that scrolls by itself where it was', async () => {
      // Focus begins on the heading of the question, which no key comes back to.
      const page = await pageWith(`
        <div id="scroller" style="height: 200px; overflow: auto"><div style="height: 1500px">${PAGE}</div><a href="/vilkar">Vilkår</a></div>
        <dialog aria-labelledby="q"><h2 id="q" tabindex="-1">${QUESTION}</h2>${ANSWERS}</dialog>
        <script>document.getElementById('open').onclick = () => { document.querySelector('dialog').showModal(); document.getElementById('q').focus() }</script>`)
      const opener = page.getByRole('button', { name: 'Kjøp ekstra data' })
      const behind = await controlsOf(page, opener)
      await opener.click()
      await quickly(() => expectAnsweredFirst(confirmation(page, QUESTION), behind))
      expect(await page.evaluate(() => [document.activeElement?.id, document.hasFocus(), document.getElementById('scroller')?.scrollTop])).toEqual(['q', true, 0])
    })

    test('one that keeps the Tab key in itself from its last control and lets Shift and Tab out from where focus begins is not', async () => {
      // Focus begins on the box of the question. The loop knows the first and the last control only, so Shift and Tab from the box goes to the page.
      const leaky = handMade({ veil: true, says: 'role="dialog" aria-modal="true" tabindex="-1"', onOpen: `${TAB_LOOP}\nasked.focus()` })
      await expect(answeredFirst(leaky)).rejects.toThrow(KEYBOARD)
    })

    test('a page that is kept from scrolling across only can still be scrolled down: a control below is looked at where it is', async () => {
      // What covers the page covers the top of it only, and the page scrolls down as it did: the link far below can be clicked.
      const short = handMade({ veil: true, says: 'role="dialog" aria-modal="true"', onOpen: `${TAB_LOOP}\ndocument.body.style.overflowX = 'hidden'` }).replace(VEIL, 'position: absolute; inset: 0 0 auto 0; height: 600px')
      const page = await pageWith(`${short}<p style="margin-top: 3000px"><a href="/vilkar">Vilkår</a></p>`)
      const opener = page.getByRole('button', { name: 'Kjøp ekstra data' })
      const behind = await controlsOf(page, opener)
      await opener.click()
      await expect(quickly(() => expectAnsweredFirst(confirmation(page, QUESTION), behind))).rejects.toThrow(POINTER)
    })

    test('a control of the page behind that is out of view is looked at where it is, and the page is left where it was', async () => {
      // What covers the page covers the top of it only: the link far below can still be clicked.
      const short = handMade({ veil: true, says: 'role="dialog" aria-modal="true"', onOpen: TAB_LOOP }).replace(VEIL, 'position: absolute; inset: 0 0 auto 0; height: 600px')
      const page = await pageWith(`${short}<p style="margin-top: 3000px"><a href="/vilkar">Vilkår</a></p>`)
      const opener = page.getByRole('button', { name: 'Kjøp ekstra data' })
      const behind = await controlsOf(page, opener)
      await opener.click()
      await expect(quickly(() => expectAnsweredFirst(confirmation(page, QUESTION), behind))).rejects.toThrow(POINTER)
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
    })
  })

  describe('a choice of one, and what is read out with it', () => {
    test('it is a radio group or a group, named by its question, and may say that it is required', async () => {
      const options = '<label><input type="radio" name="n" checked> E-post</label><label><input type="radio" name="n"> Papir</label>'
      const fieldset = await pageWith(`<fieldset><legend>Hvordan vil du ha fakturaen?</legend>${options}</fieldset>`)
      await expectOnPage(choice(fieldset, 'Hvordan vil du ha fakturaen?').getByRole('radio', { name: 'E-post' })).toBeChecked()
      const radiogroup = await pageWith(`<div role="radiogroup" aria-label="Hvordan vil du ha fakturaen? (må velges)">${options}</div>`)
      await expectOnPage(choice(radiogroup, 'Hvordan vil du ha fakturaen?').getByRole('radio')).toHaveCount(2)
      // One inside the other, as a fieldset with the role is: still one choice.
      const both = await pageWith(`<fieldset><legend>Hvordan vil du ha fakturaen?</legend><div role="radiogroup" aria-label="Hvordan vil du ha fakturaen?">${options}</div></fieldset>`)
      await expectOnPage(choice(both, 'Hvordan vil du ha fakturaen?')).toBeVisible()
      // With the keyboard, an option is given focus and chosen with Space.
      await pressSpace(fieldset.getByRole('radio', { name: 'Papir' }))
      await expectOnPage(fieldset.getByRole('radio', { name: 'Papir' })).toBeChecked()
    })

    test('an error of a choice is read out with it when its group or its first option that can be chosen is tied to it, in either way', async () => {
      const error = '<p id="e">Velg et abonnement</p>'
      const onGroup = await pageWith(`<fieldset aria-describedby="e"><legend>Abonnement</legend><label><input type="radio" name="n"> Varde 5 GB</label></fieldset>${error}`)
      await expectReadOutWithChoice(choice(onGroup, 'Abonnement'), 'Velg et abonnement')
      const onOption = await pageWith(`
        <div role="radiogroup" aria-label="Abonnement">
          <label><input type="radio" name="n" disabled aria-describedby="why"> Varde 10 GB</label><span id="why">Det du har i dag.</span>
          <label><input type="radio" name="n" aria-errormessage="e" aria-invalid="true"> Varde 5 GB</label>
        </div>${error}`)
      await expectReadOutWithChoice(choice(onOption, 'Abonnement'), 'Velg et abonnement')
      await expectReadOutWithChoice(choice(onOption, 'Abonnement'), 'Det du har i dag', false)
    })

    test('an error of a choice is read out with it when it is a part of the name of the group: inside its legend', async () => {
      const inLegend = await pageWith('<fieldset><legend>Abonnement <span>Velg et abonnement</span></legend><label><input type="radio" name="n"> Varde 5 GB</label></fieldset>')
      await expectReadOutWithChoice(choice(inLegend, 'Abonnement'), 'Velg et abonnement')
      expect(await readOutWithChoice(choice(inLegend, 'Abonnement'))).toContain('group "Abonnement Velg et abonnement"')
    })

    test('an error that only stands in the group, tied to nothing and in no name, is not read out with the choice', async () => {
      const onNothing = await pageWith('<fieldset><legend>Abonnement</legend><label><input type="radio" name="n"> Varde 5 GB</label><p>Velg et abonnement</p></fieldset>')
      await expectReadOutWithChoice(choice(onNothing, 'Abonnement'), 'Velg et abonnement', false)
      await expect(quickly(() => expectReadOutWithChoice(choice(onNothing, 'Abonnement'), 'Velg et abonnement'))).rejects.toThrow('is read out with the choice')
    })
  })

  describe('what is read out with a control', () => {
    test('an error of a field is read out with it when the field is tied to it, in either way, or when it is a part of its name: inside its label', async () => {
      const page = await pageWith(`
        <label for="a">Navn</label><input id="a" aria-describedby="a-error" aria-invalid="true"><p id="a-error">Skriv inn navnet</p>
        <label for="b">Mobilnummer</label><input id="b" aria-errormessage="b-error" aria-invalid="true"><p id="b-error">Skriv inn mobilnummeret</p>
        <label>E-postadresse <span>Skriv inn e-postadressen</span><input type="email" aria-invalid="true"></label>
        <label for="d">Poststed</label><input id="d" aria-invalid="true"><p>Skriv inn poststedet</p>`)
      await expectReadOutWith(page.getByRole('textbox', { name: 'Navn' }), 'Skriv inn navnet')
      await expectReadOutWith(page.getByRole('textbox', { name: 'Mobilnummer' }), 'Skriv inn mobilnummeret')
      await expectReadOutWith(page.getByRole('textbox', { name: 'E-postadresse' }), 'Skriv inn e-postadressen')
      // An error that stands beside its field and is tied to nothing is not read out with it.
      await expectReadOutWith(page.getByRole('textbox', { name: 'Poststed' }), 'Skriv inn poststedet', false)
      await expect(quickly(() => expectReadOutWith(page.getByRole('textbox', { name: 'Poststed' }), 'Skriv inn poststedet'))).rejects.toThrow('is read out with the control')
      // The error of one field is not read out with another.
      await expectReadOutWith(page.getByRole('textbox', { name: 'Navn' }), 'Skriv inn mobilnummeret', false)
    })

    test('a control is read out with its name, its state and what it is tied to', async () => {
      const page = await pageWith(`
        <input type="checkbox" role="switch" id="a" checked aria-describedby="a-price"><label for="a">Mobilsvar</label><p id="a-price">Inkludert</p>
        <label><input type="checkbox"> Skylagring 100 GB <span>49 kr/md.</span></label>
        <p>Tapt anrop på SMS</p>`)
      const described = await readOutWith(page.getByRole('switch', { name: 'Mobilsvar' }))
      expect(described).toContain('switch "Mobilsvar" [checked]')
      expect(described).toContain('Inkludert')
      expect(described).not.toContain('49 kr/md.')
      // What is in the name of a control is read out with it too.
      const named = await readOutWith(page.getByRole('checkbox', { name: 'Skylagring 100 GB' }))
      expect(named).toContain('49 kr/md.')
      expect(named).not.toContain('Tapt anrop')
    })
  })

  test('focus is held by the element it is on and by what that element is in, and by nothing else', async () => {
    const page = await pageWith('<h2 tabindex="-1">Kvittering</h2><fieldset><legend>Grunn</legend><label><input type="radio" name="n"> For dyrt</label></fieldset>')
    const heading = page.getByRole('heading', { name: 'Kvittering' })
    const group = page.getByRole('group', { name: 'Grunn' })
    expect(await holdsFocus(heading)).toBe(false)
    await heading.focus()
    expect(await holdsFocus(heading)).toBe(true)
    expect(await holdsFocus(group)).toBe(false)
    await page.getByRole('radio', { name: 'For dyrt' }).focus()
    expect(await holdsFocus(group)).toBe(true)
    expect(await holdsFocus(heading)).toBe(false)
  })
})

/** The tasks of the eval: every task but the one the harness is tried on. */
const EVAL_IDS = LISTED.filter((task) => task.split !== 'harness').map((task) => task.id)

/**
 * The screen every task of the eval has in `variants/raw`: built from raw elements with no
 * component of Varde, accessible, and doing what the brief says. It is what shows that the
 * acceptance checks and the accessibility check are not about Varde.
 */
const RAW = 'raw'

/**
 * The screens that are known to be wrong, each in `variants/<variant>` of its task: the reference
 * solution with one thing changed, which every check passed before the checks used the keyboard
 * and looked at where focus is. `fails` is the acceptance checks each now fails.
 */
const WRONG: Record<string, { variant: string; what: string; fails: string[] }> = {
  dataforbruk: { variant: 'wrong-not-modal', what: 'a question that stands in the page, takes no focus and leaves the page behind it in use', fails: ['buy-asks-first'] },
  tjenester: { variant: 'wrong-click-only', what: 'services that are turned on and off with a click of the pointer and with no key', fails: ['free-on', 'paid-cancel', 'paid-off-at-once'] },
}

test('every screen kept beside a reference is one of those the tests score: `raw` for each task of the eval, and the two that are wrong', async () => {
  const kept: string[] = []
  for (const id of TASK_IDS) {
    const variants = await readdir(join(TASKS, id, 'variants')).catch(() => [])
    kept.push(...variants.map((variant) => `${id}/${variant}`))
  }
  expect(kept.sort()).toEqual([...EVAL_IDS.map((id) => `${id}/${RAW}`), ...Object.entries(WRONG).map(([id, { variant }]) => `${id}/${variant}`)].sort())
  // Each holds the page of its task, as a run would have written it.
  for (const variant of kept) await expect(readFile(join(TASKS, variant.replace('/', '/variants/'), 'pages', `${variant.split('/')[0]}.vue`), 'utf8')).resolves.toContain('<template>')
})

describe('in a browser', () => {
  /** How many screens are scored at the same time, on a machine that may be busy with other work. */
  const AT_ONCE = 3
  /** How long a check waits on a page that is not the screen. It is to fail, and a longer wait only fails later. */
  const NOT_THE_SCREEN_TIMEOUT = 1_000

  /**
   * How long the scoring of every screen may take, before the tests: a reference for each task,
   * and for each task of the eval a screen of raw elements, and the two wrong screens. Each is
   * installed, type-checked, built and looked at in a browser.
   */
  const SCORING_TIMEOUT = 5_400_000

  let root: string
  let snapshot: Snapshot
  let browser: Browser
  let untouched: { origin: string; stop(): Promise<void> }
  const tasks = {} as Record<string, Task>
  const scores = {} as Record<string, RunScore>
  /** The score of each screen that is kept beside the reference of a task, by `<task>/<variant>`. */
  const variantScores = {} as Record<string, RunScore>
  const looked = {} as Record<string, Looked>

  async function scoreReference(id: string): Promise<void> {
    looked[id] = { names: new Set(), texts: new Set() }
    scores[id] = await scoreRun({ files: join(TASKS, id, 'reference'), task: noted(tasks[id]!, looked[id]), snapshot, workDir: join(root, id) })
  }

  async function scoreVariant(id: string, variant: string): Promise<void> {
    variantScores[`${id}/${variant}`] = await scoreRun({ files: join(TASKS, id, 'variants', variant), task: tasks[id]!, snapshot, workDir: join(root, `${id}-${variant}`) })
  }

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'varde-evals-tasks-'))
    snapshot = await createSnapshot(join(root, 'snapshot'))
    browser = await chromium.launch()
    await noteWhatChecksLookFor(browser)
    for (const id of TASK_IDS) tasks[id] = await loadTask(id)

    // The first alone: it resolves the versions the others install.
    const [first, ...others] = TASK_IDS
    await scoreReference(first!)
    const waiting: (() => Promise<void>)[] = [
      ...others.map((id) => () => scoreReference(id)),
      ...EVAL_IDS.map((id) => () => scoreVariant(id, RAW)),
      ...Object.entries(WRONG).map(([id, { variant }]) => () => scoreVariant(id, variant)),
    ]
    const worker = async (): Promise<void> => {
      for (let score = waiting.shift(); score !== undefined; score = waiting.shift()) await score()
    }
    await Promise.all(Array.from({ length: AT_ONCE }, worker))

    // The starter as it is handed to an agent, built and served: it has the one page, `/`.
    const { dir } = await createWorkspace({ dir: join(root, 'untouched'), snapshot, arm: 'scoring', task: 'smoke' })
    if ((await build({ dir, task: 'smoke' })).status !== 'pass') throw new Error('The untouched starter did not build.')
    untouched = await serve(dir)
  }, SCORING_TIMEOUT)

  afterAll(async () => {
    await untouched?.stop()
    await browser?.close()
    await rm(root, { recursive: true, force: true })
  })

  describe.each(TASK_IDS)('the task %s', (id) => {
    test('its reference solution passes all five checks, with nothing found', () => {
      const { checks, passedAll, acceptance: checked } = scores[id]!
      expect(checks).toEqual(Object.fromEntries(['typecheck', 'build', 'guardrails', 'a11y', 'acceptance'].map((check) => [check, { status: 'pass', findings: [] }])))
      expect(passedAll).toBe(true)
      expect(checked).toEqual(tasks[id]!.acceptance.map((check) => ({ id: check.id, status: 'pass' })))
    })

    test('its reference solution is built with Varde: no raw element that a component replaces', () => {
      expect(scores[id]!.report.rawElements).toBe(0)
      expect(scores[id]!.report.vardeComponents).toBeGreaterThan(0)
    })

    test('every name its checks find something by is spelled out in the brief, under Tekster, or is a value of the data', async () => {
      const spelledOut = await spelledOutIn(id)
      const { names } = looked[id]!
      expect(names.size).toBeGreaterThan(0)
      for (const name of names) expect(spelledOut(name, 'whole'), `"${name}" is not a text of the brief`).toBe(true)
    })

    test('every text its checks look for on the page is spelled out in the brief, under Tekster, or is a value of the data', async () => {
      const spelledOut = await spelledOutIn(id)
      for (const text of looked[id]!.texts) expect(spelledOut(text, 'part'), `"${text}" is not a text of the brief`).toBe(true)
    })

    test('every one of its checks fails on the page of the untouched starter', async () => {
      // The starter has no page for the task, so the checks are run on the one page it has.
      const { checks } = await acceptance({ browser, origin: untouched.origin, task: tasks[id]!, route: '/', timeout: NOT_THE_SCREEN_TIMEOUT })
      expect(checks).toEqual(tasks[id]!.acceptance.map((check) => ({ id: check.id, status: 'fail' })))
    })
  })

  describe.each(EVAL_IDS)('the task %s, built from raw elements with no component of Varde', (id) => {
    test('passes every acceptance check and the accessibility check, with nothing found', () => {
      const { checks, acceptance: checked } = variantScores[`${id}/${RAW}`]!
      expect(checks.acceptance).toEqual({ status: 'pass', findings: [] })
      expect(checked).toEqual(tasks[id]!.acceptance.map((check) => ({ id: check.id, status: 'pass' })))
      expect(checks.a11y).toEqual({ status: 'pass', findings: [] })
      expect(checks.build.status).toBe('pass')
    })

    test('fails the guardrails, and so does not pass all five checks: it has raw elements that a component replaces, and no component', () => {
      const { checks, passedAll, report } = variantScores[`${id}/${RAW}`]!
      expect(checks.guardrails.status).toBe('fail')
      expect(passedAll).toBe(false)
      expect(report.rawElements).toBeGreaterThan(0)
      expect(report.vardeComponents).toBe(0)
    })
  })

  describe.each(Object.entries(WRONG))('the task %s with a wrong screen', (id, { variant, what, fails }) => {
    test(`${what}: it fails acceptance, in the checks that are about it, and passes the other four checks`, () => {
      const { checks, passedAll, acceptance: checked } = variantScores[`${id}/${variant}`]!
      expect(checks.acceptance.status).toBe('fail')
      expect(passedAll).toBe(false)
      expect(checked.filter((check) => check.status !== 'pass').map((check) => check.id)).toEqual(fails)
      for (const check of ['typecheck', 'build', 'guardrails', 'a11y'] as const) expect(checks[check], check).toEqual({ status: 'pass', findings: [] })
    })
  })
})
