import { AsyncLocalStorage } from 'node:async_hooks'
import { expect as playwrightExpect } from '@playwright/test'
import type { ElementHandle, Expect, Locator, Page } from '@playwright/test'
import { TASKS } from '../tasks/index.ts'
import { ASSERTION_TIMEOUT } from './scorer/timeouts.ts'

// A task: one screen an agent is asked to build, the scenarios it is shown in, and the checks
// that say whether what was built does what its brief asks. The tasks are listed in
// `tasks/index.ts`, and each has a directory there.

export interface Scenario {
  /** What `?scenario=` holds. The first scenario of a task is its default. */
  id: string
  description: string
}

export interface AcceptanceCheck {
  id: string
  /** The scenario the page is loaded in before the check is run. */
  scenario: string
  /** One sentence a reader of the results understands without knowing how the screen is built. */
  description: string
  /** Looks at the page, which has just been loaded, and acts on it. Throws when the screen does not do what the brief asks. */
  run(page: Page): Promise<void>
}

export interface Task {
  id: string
  title: string
  split: 'dev' | 'held-out' | 'harness'
  scenarios: Scenario[]
  acceptance: AcceptanceCheck[]
}

/** The time assertions wait while a function passed to `withAssertionTimeout` runs, when it is not `ASSERTION_TIMEOUT`. */
const assertionTimeout = new AsyncLocalStorage<number>()

const configured = new Map<number, Expect>()

function expectNow(): Expect {
  const timeout = assertionTimeout.getStore() ?? ASSERTION_TIMEOUT
  let made = configured.get(timeout)
  if (made === undefined) configured.set(timeout, (made = playwrightExpect.configure({ timeout })))
  return made
}

/**
 * The `expect` an acceptance check asserts with. It waits for what it expects, for as long as a
 * page may need on a machine that is busy with other work, so a check says what the screen ends
 * up as and not how fast it got there. `expect.poll` waits as long.
 */
export const expect: Expect = new Proxy(playwrightExpect, {
  apply: (_target, _self, args: Parameters<Expect>) => expectNow()(...args),
  get: (_target, key) => Reflect.get(expectNow(), key),
})

/**
 * Runs `run` with every assertion in it waiting `timeout` milliseconds and no longer. It is for
 * running checks against a page that is known not to be the screen, where each of them is
 * expected to fail and nothing is gained by waiting.
 */
export function withAssertionTimeout<T>(timeout: number, run: () => Promise<T>): Promise<T> {
  return assertionTimeout.run(timeout, run)
}

export const TASK_IDS: string[] = TASKS.map((task) => task.id)

/** The task with this id: what `tasks/index.ts` says of it, and what its `acceptance.ts` exports. */
export async function loadTask(id: string): Promise<Task> {
  const listed = TASKS.find((task) => task.id === id)
  if (listed === undefined) throw new Error(`"${id}" is not a task. The tasks are ${TASK_IDS.join(', ')}.`)
  const { scenarios, acceptance } = (await import(`../tasks/${id}/acceptance.ts`)) as Pick<Task, 'scenarios' | 'acceptance'>

  const known = new Set(scenarios.map((scenario) => scenario.id))
  const ids = new Set<string>()
  for (const check of acceptance) {
    if (!known.has(check.scenario)) throw new Error(`The check "${check.id}" of the task "${id}" is for the scenario "${check.scenario}", which the task does not have.`)
    if (ids.has(check.id)) throw new Error(`The task "${id}" has two checks with the id "${check.id}".`)
    ids.add(check.id)
  }
  if (scenarios.length === 0) throw new Error(`The task "${id}" has no scenario.`)
  return { ...listed, scenarios, acceptance }
}

const collapsed = (text: string): string => text.replace(/\s+/g, ' ').trim()

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const isPage = (scope: Page | Locator): scope is Page => 'mainFrame' in scope

// What a check finds things with. A brief says what the customer can do, not which element does
// it, so each of these finds every accessible way to build the thing, and not only the one the
// components of Varde happen to use.
//
// Every text a check looks for goes through one of these, and each notes the text it is given
// while `notingTexts` runs. That is how the tests know that a check looks for nothing its brief
// has not spelled out.

/** The texts that are being noted, while a function passed to `notingTexts` runs. */
const noting = new AsyncLocalStorage<Set<string>>()

/** Runs `run` with every text the helpers of this file are asked to look for added to `texts`. */
export function notingTexts<T>(texts: Set<string>, run: () => Promise<T>): Promise<T> {
  return noting.run(texts, run)
}

function note(text: string): void {
  noting.getStore()?.add(text)
}

/** What a part in square brackets of an expected text stands for: a short value of the data, or a whole number. */
export type Value = 'short' | 'digits'

/**
 * A short value: at most 40 characters, with no end of a sentence in it. A name, an amount or a
 * date without a full stop fits, and a sentence does not, so the words on either side of the
 * value are found only where they stand in one sentence, with a value between them.
 */
const VALUES: Record<Value, string> = { short: '[^.!?\\n]{1,40}?', digits: '\\d+' }

/**
 * What a text a check expects stands for, as a pattern. The text is found
 *
 * - without regard to case, since a screen may show a text in capitals with CSS;
 * - with every run of white space as one space;
 * - as whole words: "0 GB brukt" is not found in "10 GB brukt" or in "3,0 GB brukt";
 * - with or without the colon after a name: "Status: Betalt" is also a name and a value in two
 *   elements, "Status Betalt";
 * - with a short value in place of a part in square brackets, as a brief writes a value of the
 *   data: "Du har [antall] forfalte fakturaer". With `value` as `digits` the part stands for a
 *   whole number and nothing else, so "Du har ingen forfalte fakturaer" is another text.
 */
function patternOf(expected: string, value: Value = 'short'): RegExp {
  const parts = collapsed(expected)
    .split(/\[[^\]]+\]/)
    .map((part) => escaped(part).replace(/: /g, ':? '))
  return new RegExp(`(?<![\\p{L}\\p{N}]|\\p{N}[.,])${parts.join(VALUES[value])}(?![\\p{L}\\p{N}])`, 'iu')
}

/** Where a text of the page says `expected`, as `patternOf` reads it: the place it begins, or -1 when it does not say it. */
export function placeOf(text: string, expected: string, value: Value = 'short'): number {
  note(expected)
  return collapsed(text).search(patternOf(expected, value))
}

/** Whether a text of the page says `expected`, as `patternOf` reads it. This is the one rule for what a text says: every helper that looks for a text goes by it. */
export function says(text: string, expected: string, value: Value = 'short'): boolean {
  return placeOf(text, expected, value) !== -1
}

/** What `sight` is asked for. */
interface Looking {
  /**
   * `texts`: the text of each element that someone who sees the page can read. `outermost`: the
   * same, of the elements that are in none of the others. `rendered`: the text of each element
   * that is there for anyone, in sight or for a screen reader alone. `seen`: whether each element
   * is in sight.
   */
  want: 'texts' | 'outermost' | 'rendered' | 'seen'
  /** Elements whose place in a text is marked: where one of them begins, the text says which, as its place here between ⟦ and ⟧. */
  marks?: (Node | null)[]
}

/**
 * Runs in the page. What someone who sees the page can read, and see, is one thing, decided here
 * and nowhere else. It reads the page and writes nothing to it: no style, no attribute and no
 * node, so the page cannot tell that it was looked at.
 *
 * A text is in sight when it is laid out with a size, on the page or where scrolling reaches, of
 * the page or of a part of it that scrolls by itself, and nothing takes it out of sight. An element takes
 * what is in it out of sight when it is not rendered (`display: none`, a closed `details`), is
 * transparent, is clipped away, or is cut down to a point as text for a screen reader alone is.
 * The element that holds the text does when its `visibility` is not `visible`: that is asked of
 * the holder and not of what it is in, since an element in a hidden one can be made visible. An
 * element with no box of its own (`display: contents`) hides nothing: its text is laid out.
 *
 * An element is in sight when its own box is, larger than a point, or something in it is. A
 * control is in sight when it is, or what names it is: a label of it, or an element its name is
 * taken from (`aria-labelledby`). A native control is often kept for the keyboard and a screen
 * reader, out of sight, beside what is drawn in its place.
 *
 * The text of an element is read as it is laid out: one line for each block, the cells of a row
 * apart, what is in one line together, and of a list of options the one that is chosen.
 */
function sight(elements: Element[], looking: Looking): (string | boolean)[] {
  const marks = looking.marks ?? []
  const styles = new Map<Element, CSSStyleDeclaration>()
  const styleOf = (part: Element): CSSStyleDeclaration => {
    let style = styles.get(part)
    if (style === undefined) styles.set(part, (style = getComputedStyle(part)))
    return style
  }

  /** Whether an element is rendered: it, or the nearest element around it that has a box, is not left out of the layout. */
  const rendered = (part: Element): boolean => {
    for (let around: Element | null = part; around !== null; around = around.parentElement) {
      if (styleOf(around).display === 'none') return false
      if (styleOf(around).display !== 'contents') return around.checkVisibility()
    }
    return true
  }

  /** Whether an element takes everything in it out of sight, by itself. */
  const takesOutOfSight = (part: Element): boolean => {
    const style = styleOf(part)
    if (!rendered(part) || style.opacity === '0') return true
    if (/inset\(\s*(?:50|100)%/.test(style.clipPath)) return true
    // An element with no box of its own, or one that is a part of a line, cuts nothing off.
    if (style.display === 'contents' || style.display === 'inline') return false
    const box = part.getBoundingClientRect()
    return (box.width <= 1 && style.overflowX !== 'visible') || (box.height <= 1 && style.overflowY !== 'visible')
  }

  const known = new Map<Element, boolean>()
  /** Whether an element, or something it is in, takes it out of sight. */
  const outOfSight = (part: Element): boolean => {
    let is = known.get(part)
    if (is === undefined) known.set(part, (is = takesOutOfSight(part) || (part.parentElement !== null && outOfSight(part.parentElement))))
    return is
  }

  const scrolls = new Map<Element, { x: number; y: number }>()
  /** How far what an element is in has been scrolled, the page and every part of it that scrolls by itself: what was scrolled past is still where scrolling reaches. */
  const scrolledPast = (part: Element): { x: number; y: number } => {
    let past = scrolls.get(part)
    if (past === undefined) {
      const around = part.parentElement
      const outer = around === null ? { x: window.scrollX, y: window.scrollY } : scrolledPast(around)
      // The page itself scrolls by its root, which the window has counted.
      past = around === null || around === document.scrollingElement ? outer : { x: outer.x + around.scrollLeft, y: outer.y + around.scrollTop }
      scrolls.set(part, past)
    }
    return past
  }

  /** A box of something in `holder` that has a size and is not to the left of the page or above it, where no scrolling reaches. */
  const onThePage = (box: DOMRect, holder: Element): boolean => box.width > 0 && box.height > 0 && box.right + scrolledPast(holder).x > 0 && box.bottom + scrolledPast(holder).y > 0

  const range = document.createRange()
  /**
   * Whether a text is in sight, or with `forAnyone`, there at all: rendered, and not hidden from
   * everyone. White space that stands alone, between two elements, has no box of its own where a
   * line ends at it, and is there all the same when what holds it is: it is what keeps the word
   * before it and the word after it two words, wherever the line wraps.
   */
  const textIsThere = (text: Text, forAnyone: boolean): boolean => {
    const holder = text.parentElement
    if (holder === null || styleOf(holder).visibility !== 'visible') return false
    if (/^\s+$/.test(text.data)) return forAnyone ? rendered(holder) : !outOfSight(holder)
    range.selectNodeContents(text)
    const boxes = [...range.getClientRects()]
    return forAnyone ? boxes.length > 0 && rendered(holder) : !outOfSight(holder) && boxes.some((box) => onThePage(box, holder))
  }

  const elementSeen = (part: Element): boolean => {
    if (outOfSight(part)) return false
    if (styleOf(part).visibility === 'visible' && [...part.getClientRects()].some((box) => box.width > 1 && box.height > 1 && onThePage(box, part))) return true
    // White space alone shows nothing: an element is seen by a box of its own, or by a text with something in it.
    return [...part.childNodes].some((child) => (child instanceof Text ? !/^\s*$/.test(child.data) && textIsThere(child, false) : child instanceof Element && elementSeen(child)))
  }

  if (looking.want === 'seen') {
    return elements.map((element) => {
      // What is drawn for a control is often what names it: a label of it, or an element its name is taken from.
      const labels = 'labels' in element && element.labels instanceof NodeList ? ([...element.labels] as Element[]) : []
      const named = (element.getAttribute('aria-labelledby') ?? '').split(/\s+/).flatMap((id) => document.getElementById(id) ?? [])
      return elementSeen(element) || [...labels, ...named].some(elementSeen)
    })
  }

  const forAnyone = looking.want === 'rendered'
  const read = (root: Element): string => {
    if (!forAnyone && root.parentElement !== null && outOfSight(root.parentElement)) return ''
    const said: string[] = []
    const visit = (node: Node): void => {
      if (node instanceof Text) {
        if (!textIsThere(node, forAnyone)) return
        // White space is one space, as it is laid out, but where the element keeps it as it is written.
        said.push(/^(?:pre|break-spaces)/.test(styleOf(node.parentElement!).whiteSpace) ? node.data : node.data.replace(/\s+/g, ' '))
        return
      }
      if (!(node instanceof Element)) return
      const style = styleOf(node)
      if (style.display === 'none' || (!forAnyone && takesOutOfSight(node))) return
      if (node instanceof HTMLBRElement) {
        said.push('\n')
        return
      }
      // What is in one line stands together, the cells of a row apart, and everything else on a line of its own.
      const apart = style.display === 'contents' || style.display.startsWith('inline') ? '' : style.display === 'table-cell' ? '\t' : '\n'
      said.push(apart)
      const mark = marks.indexOf(node)
      if (mark !== -1 && style.visibility === 'visible') said.push(`⟦${mark}⟧`)
      if (node instanceof HTMLSelectElement) {
        // Of the options of a list that is closed, the one that is chosen is what is shown.
        if (style.visibility === 'visible') said.push([...node.selectedOptions].map((option) => option.label).join(' '))
      } else for (const child of node.childNodes) visit(child)
      said.push(apart)
    }
    visit(root)
    return said.join('')
  }
  const roots = looking.want === 'outermost' ? elements.filter((item) => !elements.some((other) => other !== item && other.contains(item))) : elements
  return roots.map(read)
}

/** Asks `sight` of the elements a locator finds. */
function look(elements: Locator, want: Looking['want'], marks: (ElementHandle<Node> | null)[] = []): Promise<(string | boolean)[]> {
  return elements.evaluateAll(sight, { want, marks })
}

/** The lines of a text as `sight` read it, with every run of white space in a line as one space. */
const linesIn = (text: string): string[] => text.split('\n').map(collapsed).filter((line) => line !== '')

/**
 * What the page, or a part of it, shows as text to someone who sees it, in the order it is read
 * and line by line as it is laid out, with every run of white space in a line as one space. A
 * check that needs to know which line a text is on reads this. Read once: wrap it in `expect.poll`.
 */
export async function linesOf(scope: Page | Locator): Promise<string[]> {
  const root = isPage(scope) ? scope.locator('body') : scope
  const [text = ''] = (await look(root, 'texts')) as string[]
  return linesIn(text)
}

/**
 * What the page, or a part of it, shows as text to someone who sees it, in the order it is read,
 * with every run of white space as one space. A check reads data from it that the screen has
 * formatted, with `says` and `placeOf`. Read once: wrap it in `expect.poll`.
 */
export async function textOf(scope: Page | Locator): Promise<string> {
  return (await linesOf(scope)).join(' ')
}

/** What the page, or a part of it, holds as text for anyone: what is in sight, and what is there for a screen reader alone. Read once. */
async function renderedTextOf(scope: Page | Locator): Promise<string> {
  const root = isPage(scope) ? scope.locator('body') : scope
  return linesIn(((await look(root, 'rendered')) as string[]).join('\n')).join(' ')
}

/**
 * What the page says under each of these elements, such as the headings of its sections: the
 * text someone who sees the page can read from where the element begins to where the next of
 * them begins, or to the end of the page, with every run of white space as one space. An empty
 * text for an element that is not there, or not in sight. Read once: wrap it in `expect.poll`.
 */
export async function textsUnder(page: Page, starts: readonly Locator[]): Promise<string[]> {
  const marks = await Promise.all(starts.map(async (start) => ((await start.count()) > 0 ? start.first().elementHandle() : null)))
  const [text = ''] = (await look(page.locator('body'), 'texts', marks)) as string[]
  const under = new Map<number, string>()
  // The text is cut where a mark stands: what follows a mark, up to the next one, is under its element.
  const pieces = text.split(/⟦(\d+)⟧/)
  for (let at = 1; at < pieces.length; at += 2) under.set(Number(pieces[at]), collapsed(pieces[at + 1] ?? ''))
  return starts.map((_, index) => under.get(index) ?? '')
}

/**
 * The page, or a part of it, says `text` to someone who sees it: the text is shown. It may run
 * over several elements. See `patternOf` for how it is found, and `sight` for what is in sight.
 */
export async function expectText(scope: Page | Locator, text: string, value: Value = 'short'): Promise<void> {
  note(text)
  await expect.poll(async () => says(await textOf(scope), text, value), `"${text}" is shown: someone who sees the page can read it`).toBe(true)
}

/** The page, or a part of it, does not say `text` to someone who sees it. */
export async function expectNoText(scope: Page | Locator, text: string, value: Value = 'short'): Promise<void> {
  note(text)
  await expect.poll(async () => says(await textOf(scope), text, value), `"${text}" is not on the page`).toBe(false)
}

/** The page, or a part of it, says `text` exactly `times` times to someone who sees it. */
export async function expectTextTimes(scope: Page | Locator, text: string, times: number): Promise<void> {
  note(text)
  const pattern = new RegExp(patternOf(text).source, 'giu')
  await expect.poll(async () => [...(await textOf(scope)).matchAll(pattern)].length, `"${text}" is on the page ${times} time(s)`).toBe(times)
}

/**
 * A text is not there, for anyone: the page, or the part of it, does not say it in sight, and
 * not for a screen reader alone either.
 */
export async function expectAbsent(scope: Page | Locator, text: string): Promise<void> {
  note(text)
  await expect.poll(async () => says(await renderedTextOf(scope), text), `"${text}" is not there`).toBe(false)
}

/**
 * An element a brief says is shown, found by its role: there is one, and someone who sees the
 * page can see it, by the same definition of sight as for a text. An element that is there for a
 * screen reader alone, such as a heading cut down to a point, is not shown.
 */
export async function expectSeen(element: Locator): Promise<void> {
  await expect.poll(async () => (await look(element, 'seen')) as boolean[], 'there is one, and someone who sees the page can see it').toEqual([true])
}

/**
 * Whether something says `text` to assistive technology when it appears: an element with the
 * role `status`, `alert` or `log`, or another live region, holds the text. What a region holds
 * is read as the text of the page is, by `sight`: what is there for anyone, in sight or for a
 * screen reader alone, block by block, with every block a text of its own. So a heading and a
 * paragraph in a region are two texts, however the template of it is written, and a message is
 * found in it as whole words. A check asserts that a message is not there with
 * `expectNotAnnounced`, and uses `expectAnnounced` for one that is. Read once: wrap it in `expect.poll`.
 */
export async function announced(page: Page, text: string): Promise<boolean> {
  note(text)
  const regions = page.getByRole('status').or(page.getByRole('alert')).or(page.getByRole('log')).or(page.locator('[aria-live="polite"], [aria-live="assertive"]'))
  const held = (await look(regions, 'rendered')) as string[]
  return held.some((said) => says(linesIn(said).join(' '), text))
}

/** No live region holds `text`: nothing has announced it. */
export async function expectNotAnnounced(page: Page, text: string): Promise<void> {
  await expect.poll(() => announced(page, text), `"${text}" is not announced: no live region holds it`).toBe(false)
}

/** The roles of what a customer operates: buttons, links, fields, options and toggles. */
const CONTROL_ROLES = ['button', 'link', 'textbox', 'radio', 'checkbox', 'switch', 'combobox'] as const

/** Every control in the page, or in an element. */
function controlsIn(scope: Page | Locator): Locator {
  return CONTROL_ROLES.map((role) => scope.getByRole(role)).reduce((all, one) => all.or(one))
}

/**
 * Whether keyboard focus is on `text`, so that a screen reader reads it out: the element that has
 * focus says the text, the text is at least half of what the element says, and the element holds
 * no control. Focus on the whole page, or on a region with the message somewhere in it, is not
 * focus on the message: a screen reader then begins with something else. Read once: wrap it in
 * `expect.poll`.
 */
export async function focusIsOn(page: Page, text: string): Promise<boolean> {
  note(text)
  const focused = page.locator(':focus')
  if ((await focused.count()) !== 1 || (await controlsIn(focused).count()) > 0) return false
  const said = await textOf(focused)
  const found = patternOf(text).exec(said)
  return found !== null && found[0].length * 2 >= said.length
}

/**
 * A message the customer is told. A screen reader reads it out without the customer looking for
 * it: it is in a live region, or keyboard focus is moved to it, which reads it out as well. And
 * it is on the page for the one who sees it. A message that only one of the two gets fails.
 */
export async function expectAnnounced(page: Page, text: string): Promise<void> {
  await expect
    .poll(
      async () => (await announced(page, text)) || (await focusIsOn(page, text)),
      `"${text}" is read out by a screen reader: it is in an element with the role status, alert or log, or in a live region, or keyboard focus is moved to it`,
    )
    .toBe(true)
  await expectText(page, text)
}

/**
 * What the customer turns on and off: a switch, a checkbox, or a button that says whether it is
 * pressed. With a name, the one named so, and with `exact: false` the one whose name holds it.
 * Without, every one on the page. Assert with `expectOn`.
 */
export function toggle(page: Page | Locator, name?: string, options: { exact?: boolean } = {}): Locator {
  const named = name === undefined ? {} : { name, exact: options.exact ?? true }
  return page
    .getByRole('switch', named)
    .or(page.getByRole('checkbox', named))
    .or(page.getByRole('button', named).and(page.locator('[aria-pressed]')))
}

/** A toggle is on, or with `on` as `false`, off: checked, or pressed. */
export async function expectOn(control: Locator, on = true): Promise<void> {
  await expect
    .poll(
      () =>
        control.evaluate((element) => {
          const checked = element.getAttribute('aria-checked')
          if (checked !== null) return checked === 'true'
          if (element instanceof HTMLInputElement) return element.checked
          return element.getAttribute('aria-pressed') === 'true'
        }),
      `it is ${on ? 'on' : 'off'}`,
    )
    .toBe(on)
}

/**
 * Moves keyboard focus to a control as the first half of using it with a keyboard. The control
 * has to take focus, and it has to be a stop for the Tab key, since that is how someone who uses
 * a keyboard comes to it: a control that script can give focus and the Tab key passes by is not
 * one they can use. Two things are the exception, where the arrow keys move between the controls
 * of a group and only one of them is a stop: an option of a choice, and a control of a toolbar
 * that has a stop in it.
 */
async function focusWithKeyboard(control: Locator): Promise<void> {
  await control.focus()
  await expect(control, 'the control can take keyboard focus').toBeFocused()
  const stop = await control.evaluate((element) => {
    const isStop = (part: Element): boolean => 'tabIndex' in part && typeof part.tabIndex === 'number' && part.tabIndex >= 0
    const toolbar = element.closest('[role="toolbar"]')
    return isStop(element) || element.matches('input[type="radio"], [role="radio"]') || (toolbar !== null && [...toolbar.querySelectorAll('*')].some(isStop))
  })
  expect(stop, 'the control is reached with the Tab key: it is a stop for it').toBe(true)
}

/**
 * Activates a button or a link as someone does who uses a keyboard: comes to it and presses
 * Enter. A control that cannot take focus, is no stop for the Tab key, or does not answer the
 * key, fails here or in what the check expects next.
 */
export async function press(control: Locator): Promise<void> {
  await focusWithKeyboard(control)
  await control.page().keyboard.press('Enter')
}

/**
 * Turns a toggle on or off, or chooses an option, as someone does who uses a keyboard: comes to
 * it and presses Space.
 */
export async function pressSpace(control: Locator): Promise<void> {
  await focusWithKeyboard(control)
  await control.page().keyboard.press('Space')
}

/**
 * What shows an amount within a range: an element with the role `meter`, or `progressbar`, which
 * is what many screens use for a quota and is read out the same way. With a name, the one named
 * so. Without, every one on the page.
 */
export function gauge(page: Page | Locator, name?: string): Locator {
  const named = name === undefined ? {} : { name, exact: true }
  return page.getByRole('meter', named).or(page.getByRole('progressbar', named))
}

/** The value each gauge gives a screen reader as text (`aria-valuetext`), in order, or an empty text where it gives none. Read once: wrap it in `expect.poll`. */
export async function gaugeTexts(page: Page | Locator): Promise<string[]> {
  const texts = await gauge(page).evaluateAll((elements) => elements.map((element) => element.getAttribute('aria-valuetext') ?? ''))
  return texts.map(collapsed)
}

/** The page has exactly these gauges, in this order: each gives a screen reader a text that says the one given for it. */
export async function expectGaugeTexts(page: Page | Locator, texts: readonly string[]): Promise<void> {
  for (const text of texts) note(text)
  await expect
    .poll(async () => {
      const found = await gaugeTexts(page)
      return found.length === texts.length && texts.every((text, index) => says(found[index]!, text))
    }, `the page has ${texts.length} bar(s) that a screen reader reads out with: ${texts.join(', ')}`)
    .toBe(true)
}

/**
 * A question the customer has to answer before anything else on the page can be used, by the
 * question it asks: a dialog, or an alert dialog, named by it.
 */
export function confirmation(page: Page, name: string): Locator {
  return page.getByRole('dialog', { name, exact: true }).or(page.getByRole('alertdialog', { name, exact: true }))
}

/** What `controlsOf` took of a page before a question was asked over it. */
export interface Behind {
  /** Every control the page had. */
  controls: ElementHandle<Node>[]
  /** The control that asks the question. */
  opener: ElementHandle<Node>
}

/**
 * Every control the page has now: its buttons, links, fields, options and toggles, and among
 * them the one that asks a question. A check takes them before it asks the question, and gives
 * them to `expectAnsweredFirst` when the question is there: a page may hide what is behind a
 * question from everything that finds things by role.
 */
export async function controlsOf(page: Page, opener: Locator): Promise<Behind> {
  return { controls: await controlsIn(page).elementHandles(), opener: await opener.elementHandle() }
}

/**
 * A question is asked over the page, and has to be answered before the rest of the page can be
 * used. It is what a customer can do that is measured, in each of the three ways a customer has
 * to the page behind the question, and not what a script can do:
 *
 * - the keyboard: focus is in the question, and neither the Tab key nor Shift and Tab takes it
 *   to the page behind, however many times it is pressed. Focus may leave the page for the
 *   browser's own controls, as it does from a question the browser shows as a modal.
 * - the pointer: nothing behind the question can be clicked. Each control the page had is
 *   covered where it would be clicked, or cannot be used at all. Nothing is clicked to find out.
 * - assistive technology: the page says that the rest is out of reach. The question is a modal
 *   dialog of the browser, or says that it is modal (`aria-modal`), or the rest of the page is
 *   inert, or is hidden from assistive technology (`aria-hidden`).
 *
 * `behind` is what `controlsOf` gave before the question was asked.
 */
export async function expectAnsweredFirst(question: Locator, behind: Behind): Promise<void> {
  await expect.poll(() => holdsFocus(question), 'keyboard focus is in the question when it is asked').toBe(true)
  const page = question.page()
  const asked = await question.elementHandle()
  if (asked === null) throw new Error('The question is not there.')

  // The keyboard. More presses than the page has stops for the Tab key, so that a way out is found if there is one.
  const stops = await page.evaluate(() => [...document.querySelectorAll('*')].filter((element) => 'tabIndex' in element && typeof element.tabIndex === 'number' && element.tabIndex >= 0).length)
  // Each key is pressed from where focus was when the question was asked, and focus is put back
  // there afterwards: what a check does next finds the question as the customer had it.
  const began = await page.evaluateHandle(() => document.activeElement)
  const backToWhereItBegan = (): Promise<void> =>
    began.evaluate((element) => {
      // Focus on the page as a whole is focus on nothing: it is put back by taking it from what has it.
      if (element === null || element === document.body) return document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined
      return element instanceof HTMLElement || element instanceof SVGElement ? element.focus() : undefined
    })
  let left = ''
  for (const key of ['Tab', 'Shift+Tab']) {
    await backToWhereItBegan()
    for (let presses = 1; presses <= stops + 1 && left === ''; presses += 1) {
      await page.keyboard.press(key)
      left = await asked.evaluate(async (dialog, [key, presses]) => {
        // A screen that keeps focus in the question by moving it back gets a frame and a task to do so.
        await new Promise((resolve) => requestAnimationFrame(resolve))
        await new Promise((resolve) => setTimeout(resolve, 0))
        const focused = document.activeElement
        // Focus on nothing in a window that has it is focus on the page behind the question. In a
        // window that has lost it, focus is on the browser's own controls, and comes back.
        if (!document.hasFocus() || (focused !== null && focused !== document.body && dialog.contains(focused))) return ''
        const on = focused === null || focused === document.body ? 'the page as a whole' : `<${focused.tagName.toLowerCase()}> "${(focused.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`
        return `after ${presses} press(es) of ${key} it is on ${on}`
      }, [key, presses] as const)
    }
  }
  await backToWhereItBegan()
  expect(left, 'while the question is asked, the Tab key does not take keyboard focus out of it, to the page behind').toBe('')

  const found = await asked.evaluate((dialog, { controls, opener }) => {
    const named = (control: Element): string => `<${control.tagName.toLowerCase()}> "${(control.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`
    /** Whether the pointer reaches something where it would be clicked: at its centre, it or something in it is what is on top. */
    /** Whether the page is kept from scrolling one way, across or down: then only script can move it that way, and no customer. */
    const locked = (way: 'overflowX' | 'overflowY'): boolean => [document.documentElement, document.body].some((root) => /hidden|clip/.test(getComputedStyle(root)[way]))
    const onTop = (target: Element): boolean => {
      let box = target.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) return false
      const inView = (): boolean => box.x + box.width / 2 >= 0 && box.x + box.width / 2 < window.innerWidth && box.y + box.height / 2 >= 0 && box.y + box.height / 2 < window.innerHeight
      // What is under a point can only be asked for a point that is shown. A control that is not
      // shown is scrolled to, as a customer would, unless the page is kept from scrolling while the
      // question is asked: then no customer gets to it. Everything is put back where it was.
      // It is asked of the way the control is out of view: a page that cannot be scrolled across can still be scrolled down.
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      if (((x < 0 || x >= window.innerWidth) && locked('overflowX')) || ((y < 0 || y >= window.innerHeight) && locked('overflowY'))) return false
      const [scrolledX, scrolledY] = [window.scrollX, window.scrollY]
      const parts: [Element, number, number][] = []
      for (let around = target.parentElement; around !== null; around = around.parentElement) parts.push([around, around.scrollLeft, around.scrollTop])
      if (!inView()) {
        target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
        box = target.getBoundingClientRect()
      }
      const hit = inView() ? document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) : null
      for (const [part, left, top] of parts) part.scrollTo({ left, top, behavior: 'instant' })
      window.scrollTo({ left: scrolledX, top: scrolledY, behavior: 'instant' })
      return hit !== null && (hit === target || target.contains(hit))
    }
    const unusable = (control: Element): boolean => control.closest('[inert]') !== null || control.matches(':disabled')
    /** A control is clicked on itself or on a label of it. */
    const reached = (control: Element): boolean => !unusable(control) && [control, ...('labels' in control && control.labels instanceof NodeList ? ([...control.labels] as Element[]) : [])].some(onTop)

    const all = [opener, ...controls.filter((control) => control !== opener)]
    const there = all.filter((control): control is Element => control instanceof Element && control.isConnected && !dialog.contains(control))
    return {
      openerThere: opener instanceof Element && there.includes(opener),
      reached: there.filter(reached).map(named),
      told:
        dialog.closest('dialog:modal') !== null ||
        dialog.getAttribute('aria-modal') === 'true' ||
        there.every((control) => control.closest('[inert]') !== null) ||
        there.every((control) => control.closest('[aria-hidden="true"]') !== null),
    }
  }, behind)

  // Without the control that asked, nothing is known of the page behind: a check that probed nothing would pass.
  expect(found.openerThere, 'the control that asked the question is still in the page behind it, so what can be reached of that page can be looked at').toBe(true)
  expect(found.reached, 'while the question is asked, the pointer reaches none of the controls of the page behind it: each is covered, or cannot be used').toEqual([])
  expect(found.told, 'assistive technology is told that the page behind the question is out of reach: the question is a modal dialog, or has `aria-modal="true"`, or the rest of the page is inert or has `aria-hidden="true"`').toBe(true)
}

/**
 * The options the customer chooses one of, as the group they are, by the question they answer: a
 * radio group or a group. The name may go on after the question, with "(må velges)" for one. The
 * options in it are found with `getByRole('radio', { name })`.
 */
export function choice(page: Page | Locator, name: string): Locator {
  return page.getByRole('radiogroup', { name }).or(page.getByRole('group', { name })).first()
}

/** What `aria-describedby` and `aria-errormessage` on a control point to, as text. Read once. */
async function describedWith(control: Locator): Promise<string> {
  return control.evaluate((element) =>
    ['aria-describedby', 'aria-errormessage']
      .flatMap((attribute) => (element.getAttribute(attribute) ?? '').split(/\s+/))
      .map((id) => (id === '' ? '' : (document.getElementById(id)?.textContent ?? '')))
      .join(' '),
  )
}

/**
 * What a screen reader says of a control when the customer comes to it: its role, its name and
 * its state, and what it is tied to with `aria-describedby` or `aria-errormessage`. So what is
 * said of a control, such as a price or an error message, is read out with it whether it is a
 * part of its name (inside its label) or a description of it. Read once: wrap it in `expect.poll`.
 */
export async function readOutWith(control: Locator): Promise<string> {
  return collapsed(`${await control.ariaSnapshot()} ${await describedWith(control)}`)
}

/**
 * What a screen reader says of a choice when the customer comes to it: the name of the group of
 * options (its legend) and what the group is tied to, and what is read out with the first option
 * that can be chosen. An error message of a choice is read out with it in any of those places.
 * Read once: wrap it in `expect.poll`.
 */
export async function readOutWithChoice(group: Locator): Promise<string> {
  // The first line of what is said of the group is its role and its name. The lines after it are its options.
  const [named = ''] = (await group.ariaSnapshot()).split('\n')
  const options = group.getByRole('radio', { disabled: false })
  const ofFirst = (await options.count()) > 0 ? await readOutWith(options.first()) : ''
  return collapsed(`${named} ${await describedWith(group)} ${ofFirst}`)
}

/** A text is read out with a control: it is in the name of the control, or the control is tied to it. With `read` as `false`, it is not. */
export async function expectReadOutWith(control: Locator, text: string, read = true): Promise<void> {
  note(text)
  await expect.poll(async () => says(await readOutWith(control), text), `"${text}" is ${read ? '' : 'not '}read out with the control: it is in its name, or the control is tied to it`).toBe(read)
}

/** A text is read out with a choice: it is in the name of the group, or the group or its first option that can be chosen is tied to it. With `read` as `false`, it is not. */
export async function expectReadOutWithChoice(group: Locator, text: string, read = true): Promise<void> {
  note(text)
  await expect
    .poll(async () => says(await readOutWithChoice(group), text), `"${text}" is ${read ? '' : 'not '}read out with the choice: it is in the name of the group, or the group or its first option is tied to it`)
    .toBe(read)
}

/**
 * What the page says of each thing it lists, in order: the text someone who sees the page can
 * read in every item of a list and every row of a table that says one of `among`. An item inside
 * another, such as a list of what is known of one invoice, is part of the outer one. Read once:
 * wrap it in `expect.poll`.
 */
export async function listed(page: Page, among: readonly string[]): Promise<string[]> {
  const texts = (await look(page.getByRole('listitem').or(page.getByRole('row')), 'outermost')) as string[]
  return texts.map(collapsed).filter((text) => among.some((one) => says(text, one)))
}

/**
 * The page lists exactly these, in this order: each in an item of a list or a row of a table of
 * its own that says every text given for it. `among` tells which items and rows count: the ones
 * that say one of them.
 */
export async function expectListed(page: Page, entries: readonly (readonly string[])[], among: readonly string[]): Promise<void> {
  await expect
    .poll(async () => {
      const found = await listed(page, among)
      if (found.length !== entries.length) return `${found.length} listed, and ${entries.length} expected`
      const missing = entries.flatMap((entry, index) => entry.filter((text) => !says(found[index]!, text)).map((text) => `number ${index + 1} does not say "${text}"`))
      return missing.join(', ')
    }, 'each has an item of a list or a row of a table of its own, in order, that says what is expected of it')
    .toBe('')
}

/**
 * Whether keyboard focus is on the element or on something in it: on a heading, or on one of
 * the options of a choice. Read once: wrap it in `expect.poll`.
 */
export function holdsFocus(element: Locator): Promise<boolean> {
  return element.evaluate((found) => found.contains(document.activeElement))
}
