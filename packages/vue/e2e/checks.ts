import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'

/*
 * The whole-system checks, each as a function of a page. A check looks at the page as it is
 * (the caller has loaded it, sized it and set the media features the check is about) and
 * returns what it found wrong. An empty list is a pass. Nothing here knows where the page came
 * from, so the same functions check an example in the gallery and any other page.
 */

/** One thing a check found wrong: the element, as the start of its HTML, and what is wrong with it. */
export interface Finding {
  element: string
  problem: string
}

/** The axe rule tags that together make up WCAG 2.2, levels A and AA. */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** What takes a pointer action or keyboard focus. */
export const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * What must keep a drawn border in forced colours, where a background is replaced and a border
 * is what still shows the extent of a control: the native controls, a dialog, and a link that
 * is drawn as a button.
 */
export const BORDERED = 'button, input, select, textarea, dialog, a.vd-button'

/**
 * The key that moves focus to the next stop of any kind. In Safari on macOS, Tab alone moves
 * between text fields and pop-up menus only, and Option-Tab is the key for the "next field,
 * pop-up menu, or clickable item (such as a link)" (Apple, Safari User Guide, "Keyboard shortcuts
 * and gestures in Safari on Mac", retrieved 2026-11-29). Playwright's WebKit does the same.
 */
export const TAB_KEY = { chromium: 'Tab', firefox: 'Tab', webkit: 'Alt+Tab' } as const

/**
 * What a browser writes to the console by itself, about itself, that says nothing of the page.
 * Each entry is a part of the message, with the reason it is passed over.
 */
const FROM_THE_BROWSER = [
  // Firefox, about any site it has not yet seen a user act on. It says so of `localhost` too.
  'has been classified as a bounce tracker',
]

/**
 * Starts recording what goes wrong in the page from now on: an uncaught error, and anything
 * written to the console as an error or a warning, which is where Vue reports a component it
 * could not resolve or a prop of the wrong type. Returns the list the findings are added to.
 * Call it before the page is loaded.
 */
export function recordPageProblems(page: Page): Finding[] {
  const findings: Finding[] = []
  page.on('pageerror', (error) => findings.push({ element: 'page', problem: `uncaught error: ${error.message}` }))
  page.on('console', (message) => {
    const type = message.type()
    if (FROM_THE_BROWSER.some((part) => message.text().includes(part))) return
    if (type === 'error' || type === 'warning') findings.push({ element: 'page', problem: `console ${type}: ${message.text()}` })
  })
  return findings
}

/** The axe violations in the page as it is, against WCAG 2.2 A and AA: one finding for each element that breaks a rule. */
export async function findAxeViolations(page: Page): Promise<Finding[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
  return violations.flatMap((violation) =>
    violation.nodes.map((node) => ({
      element: node.html.slice(0, 120),
      problem: `${violation.id}: ${violation.help}. ${(node.failureSummary ?? '').replaceAll('\n', ' ')}`,
    })),
  )
}

/*
 * WCAG 2.2, Success Criterion 2.5.8 Target Size (Minimum), Level AA. Quoted from
 * https://www.w3.org/TR/WCAG22/#target-size-minimum, retrieved 2026-11-29:
 *
 *   "The size of the target for pointer inputs is at least 24 by 24 CSS pixels, except when:
 *
 *    Spacing: Undersized targets (those less than 24 by 24 CSS pixels) are positioned so that
 *    if a 24 CSS pixel diameter circle is centered on the bounding box of each, the circles do
 *    not intersect another target or the circle for another undersized target;
 *
 *    Equivalent: The function can be achieved through a different control on the same page that
 *    meets this criterion;
 *
 *    Inline: The target is in a sentence or its size is otherwise constrained by the
 *    line-height of non-target text;
 *
 *    User Agent Control: The size of the target is determined by the user agent and is not
 *    modified by the author;
 *
 *    Essential: A particular presentation of the target is essential or is legally required
 *    for the information being conveyed."
 *
 * and its definition of a target: "region of the display that will accept a pointer action,
 * such as the interactive area of a user interface component".
 *
 * How each part is decided here:
 *
 * - The target. The element's box, or, when that is too small, the 24 by 24 square centred on
 *   it, if a pointer action at its centre and at each of its corners reaches the element. That
 *   is how a link that a pseudo-element stretches over its card is measured as what it is.
 * - Spacing. As written, with the element's box as its bounding box. Circles that only touch
 *   do not intersect.
 * - Equivalent. Decided for links only: another link on the page to the same address that is
 *   itself large enough. Whether two other controls do the same thing is not something a
 *   check can tell, so nothing else is let through on this ground.
 * - Inline. The target is laid out inline and shares a line with text that is not in any
 *   target: that is a target in a sentence, and that text is what constrains its height. Text
 *   elsewhere in the same block, such as a heading above a link that stands alone on its
 *   line, does not make the link inline.
 * - User agent control. A native form control that no rule of the page's stylesheets, and no
 *   inline style, gives a size, a padding, a border width, a font size or an appearance.
 * - Essential. Not something a check can tell. The caller passes a selector for the targets a
 *   person has decided it for, or nothing.
 */
export async function findUndersizedTargets(
  page: Page,
  { min = 24, essential = null }: { min?: number; essential?: string | null } = {},
): Promise<Finding[]> {
  return page.locator(FOCUSABLE).filter({ visible: true }).evaluateAll(undersizedTargetsInPage, { min, essential })
}

function undersizedTargetsInPage(targets: Element[], { min, essential }: { min: number; essential: string | null }): Finding[] {
  const boxes = targets.map((target) => target.getBoundingClientRect())
  const centre = (box: DOMRect) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })

  const reaches = (target: Element, x: number, y: number): boolean => {
    const hit = document.elementFromPoint(x, y)
    return hit !== null && target.contains(hit)
  }

  // The target itself: the box, or the square around its centre that still reaches the element.
  const isLargeEnough = (index: number): boolean => {
    const box = boxes[index]!
    if (box.width >= min && box.height >= min) return true
    targets[index]!.scrollIntoView({ block: 'center', inline: 'center' })
    const { x, y } = centre(targets[index]!.getBoundingClientRect())
    const reach = min / 2 - 0.5
    const points = [[0, 0], [-reach, -reach], [reach, -reach], [-reach, reach], [reach, reach]] as const
    return points.every(([dx, dy]) => reaches(targets[index]!, x + dx, y + dy))
  }

  const largeEnough = targets.map((_, index) => isLargeEnough(index))
  const radius = min / 2

  const isSpaced = (index: number): boolean => {
    const own = centre(boxes[index]!)
    return targets.every((_, other) => {
      if (other === index) return true
      const box = boxes[other]!
      const nearest = { x: Math.min(Math.max(own.x, box.left), box.right), y: Math.min(Math.max(own.y, box.top), box.bottom) }
      if (Math.hypot(own.x - nearest.x, own.y - nearest.y) < radius) return false
      if (largeEnough[other]) return true
      const theirs = centre(box)
      return Math.hypot(own.x - theirs.x, own.y - theirs.y) >= radius * 2
    })
  }

  const hasEquivalent = (index: number): boolean => {
    const target = targets[index]!
    if (!(target instanceof HTMLAnchorElement)) return false
    return targets.some((other, at) => at !== index && other instanceof HTMLAnchorElement && other.href === target.href && largeEnough[at])
  }

  const isInline = (index: number): boolean => {
    const target = targets[index]!
    if (getComputedStyle(target).display !== 'inline') return false
    let block = target.parentElement
    while (block !== null && getComputedStyle(block).display === 'inline') block = block.parentElement
    if (block === null) return false
    // Where the target is drawn: one box for each line it is on.
    const lines = [...target.getClientRects()]
    const onALineOfTheTarget = (box: DOMRect): boolean =>
      box.width > 1 &&
      lines.some((line) => Math.min(line.bottom, box.bottom) - Math.max(line.top, box.top) > Math.min(line.height, box.height) / 2)
    const range = document.createRange()
    const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
    for (let text = texts.nextNode(); text !== null; text = texts.nextNode()) {
      if ((text.textContent ?? '').trim() === '' || targets.some((other) => other.contains(text))) continue
      range.selectNodeContents(text)
      if ([...range.getClientRects()].some(onALineOfTheTarget)) return true
    }
    return false
  }

  const SIZING = /^(width|height|inline-size|block-size|min-|max-|padding|border-.*width|font-size|line-height|appearance|-webkit-appearance|box-sizing|display)/
  const sizes = (style: CSSStyleDeclaration): boolean => [...style].some((property) => SIZING.test(property))
  const rulesOf = (rules: CSSRuleList): CSSStyleRule[] =>
    [...rules].flatMap((rule) => (rule instanceof CSSStyleRule ? [rule] : 'cssRules' in rule ? rulesOf(rule.cssRules as CSSRuleList) : []))
  const pageRules = [...document.styleSheets].flatMap((sheet) => rulesOf(sheet.cssRules))

  const isSizedByTheUserAgent = (index: number): boolean => {
    const target = targets[index]!
    if (!target.matches('input, select, textarea, button')) return false
    if (target instanceof HTMLElement && sizes(target.style)) return false
    return !pageRules.some((rule) => {
      try {
        return target.matches(rule.selectorText) && sizes(rule.style)
      } catch {
        return false
      }
    })
  }

  return targets.flatMap((target, index) => {
    if (largeEnough[index]) return []
    if (isSpaced(index) || hasEquivalent(index) || isInline(index) || isSizedByTheUserAgent(index)) return []
    if (essential !== null && target.matches(essential)) return []
    const box = boxes[index]!
    return [{ element: target.outerHTML.slice(0, 120), problem: `the target is ${box.width} by ${box.height} CSS pixels, under ${min} by ${min}` }]
  })
}

/**
 * What does not fit the width of the viewport as it is. Set the viewport to 320 CSS pixels wide
 * before calling it to check reflow. Reported are:
 *
 * - the page scrolling sideways;
 * - a box that ends past the right edge of the viewport, or starts before its left edge;
 * - a box whose content is wider than it is, whatever the box does with what sticks out: shows
 *   it, clips it or scrolls it. That is how a long word is found inside a dialog or another
 *   scroll container, where it does not make the page any wider.
 *
 * Left out are a box of at most one pixel each way, which is text hidden from sight on purpose
 * and kept for assistive technology, and the controls a user types or chooses in, whose value
 * scrolls inside them by design. An inline box is not measured against its own width, because
 * it has none (Firefox still gives its content a width): what sticks out of a line shows up in
 * the block that holds the line. Widths are compared with a pixel to spare, for rounding.
 */
export async function findReflowFailures(page: Page): Promise<Finding[]> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const found: Finding[] = []
    const pageWidth = document.documentElement.scrollWidth
    if (pageWidth > width) found.push({ element: 'page', problem: `the page scrolls sideways: it is ${pageWidth} wide in a viewport of ${width}` })
    for (const element of document.querySelectorAll('*')) {
      const box = element.getBoundingClientRect()
      if (box.width <= 1 && box.height <= 1) continue
      const html = element.outerHTML.slice(0, 120)
      if (box.right > width) found.push({ element: html, problem: `ends at ${box.right}, past the viewport's ${width}` })
      if (box.left < 0) found.push({ element: html, problem: `starts at ${box.left}, before the left edge of the viewport` })
      const measured = !element.matches('input, textarea, select') && getComputedStyle(element).display !== 'inline'
      if (measured && element.scrollWidth > element.clientWidth + 1)
        found.push({ element: html, problem: `its content is ${element.scrollWidth} wide in a box of ${element.clientWidth}` })
    }
    return found
  })
}

/**
 * The elements matching `selector` that do not draw a border on every side: a side with the
 * style `none` or `hidden`, or with no width. Meant for a page in forced colours.
 */
export async function findMissingBorders(page: Page, selector: string = BORDERED): Promise<Finding[]> {
  return page.locator(selector).evaluateAll((elements) =>
    elements.flatMap((element) => {
      const style = getComputedStyle(element)
      const styles = [style.borderTopStyle, style.borderRightStyle, style.borderBottomStyle, style.borderLeftStyle]
      const widths = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth]
      const drawn = styles.every((side, at) => side !== 'none' && side !== 'hidden' && Number.parseFloat(widths[at]!) > 0)
      return drawn
        ? []
        : [{ element: element.outerHTML.slice(0, 120), problem: `the border style is ${styles.join(' ')} and its width ${widths.join(' ')}` }]
    }),
  )
}

/**
 * Presses Tab onto every stop the page has, in order, and returns each one that then shows no
 * focus, or that Tab did not reach. `tabKey` is the key that moves to the next stop in the
 * browser the page is in: see `TAB_KEY`.
 *
 * Focus is visible when an outline (a style other than `none`, at least 2 pixels wide) is on
 * the focused element, or on an ancestor that gains it when the element takes focus. The
 * ancestor counts because a component may draw the ring around what the focused element
 * covers: the linked `VdCard` draws it around the whole card, which its link is stretched
 * over, and takes it off the link. An ancestor's outline is compared before and after the
 * element takes focus, so one that is there anyway, and says nothing about focus, does not count.
 *
 * Each stop is reached from the one before it, which is given focus from script, so the press
 * that is looked at is always a single Tab. The first is reached backwards from the second,
 * or, when it is the only one, forwards from the top of the page: there an open modal dialog
 * can itself be the first thing Tab lands on in Firefox and WebKit, and one more press moves
 * on from it.
 */
export async function findFocusNotVisible(page: Page, tabKey: string = 'Tab'): Promise<Finding[]> {
  const stops = await page.evaluate(tabStopsInPage, FOCUSABLE)
  const found: Finding[] = []
  for (const [position, stop] of stops.entries()) {
    const from = position > 0 ? stops[position - 1]! : (stops[1] ?? null)
    // A click in the corner of the page, where there is nothing, takes focus off whatever has
    // it and makes the top of the page the place Tab goes on from.
    if (from === null) await page.mouse.click(1, 1)
    else
      await page.evaluate(({ selector, index }) => (document.querySelectorAll(selector)[index] as HTMLElement).focus(), {
        selector: FOCUSABLE,
        index: from,
      })
    // Whether each ancestor of the stop draws an outline, from its parent up to the root.
    const outlinedAncestors = (): Promise<boolean[]> =>
      page.evaluate(
        ({ selector, index }) => {
          const drawn: boolean[] = []
          for (let element = document.querySelectorAll(selector)[index]!.parentElement; element !== null; element = element.parentElement) {
            const style = getComputedStyle(element)
            drawn.push(style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) >= 2)
          }
          return drawn
        },
        { selector: FOCUSABLE, index: stop },
      )
    const read = () =>
      page.evaluate((selector) => {
        const element = document.activeElement ?? document.body
        const style = getComputedStyle(element)
        return {
          index: [...document.querySelectorAll(selector)].indexOf(element),
          tag: element.localName,
          html: element.outerHTML.slice(0, 120),
          outlineStyle: style.outlineStyle,
          outlineWidth: Number.parseFloat(style.outlineWidth),
        }
      }, FOCUSABLE)
    const before = await outlinedAncestors()
    await page.keyboard.press(position === 0 && from !== null ? `Shift+${tabKey}` : tabKey)
    let focused = await read()
    if (from === null && focused.tag === 'dialog') {
      await page.keyboard.press(tabKey)
      focused = await read()
    }
    if (focused.index !== stop) {
      const expected = await page.evaluate(({ selector, index }) => document.querySelectorAll(selector)[index]!.outerHTML.slice(0, 120), {
        selector: FOCUSABLE,
        index: stop,
      })
      found.push({ element: expected, problem: `Tab did not reach it: focus went to ${focused.html}` })
      continue
    }
    const onItself = focused.outlineStyle !== 'none' && focused.outlineWidth >= 2
    const gainedByAnAncestor = (await outlinedAncestors()).some((drawn, level) => drawn && !before[level])
    if (!onItself && !gainedByAnAncestor)
      found.push({
        element: focused.html,
        problem: `with keyboard focus its outline is ${focused.outlineStyle} ${focused.outlineWidth}px, and no ancestor gains one`,
      })
  }
  return found
}

/**
 * Runs in the page. Returns where Tab stops, as indexes into the elements `selector` matches:
 * what is shown and not disabled, inside the modal dialog when one is open, and one radio of
 * each group, the chosen one or else the first.
 */
function tabStopsInPage(selector: string): number[] {
  const modal = document.querySelector('dialog:modal')
  return [...document.querySelectorAll(selector)].flatMap((element, index) => {
    if (element.getClientRects().length === 0 || getComputedStyle(element).visibility !== 'visible') return []
    if (element.matches(':disabled')) return []
    if (modal !== null && !modal.contains(element)) return []
    if (element instanceof HTMLInputElement && element.type === 'radio') {
      const group = [...document.querySelectorAll<HTMLInputElement>('input[type="radio"]:enabled')].filter(
        (radio) => radio.name === element.name && radio.form === element.form,
      )
      if (element !== (group.find((radio) => radio.checked) ?? group[0])) return []
    }
    return [index]
  })
}

/**
 * Every element, and what it draws before and after itself and behind itself as a dialog, that
 * has a transition with a duration or an animation. Meant for a page where reduced motion is
 * asked for.
 */
export async function findMotion(page: Page): Promise<Finding[]> {
  return page.evaluate(() => {
    const found: Finding[] = []
    for (const element of document.querySelectorAll('*')) {
      const pseudos = [undefined, '::before', '::after', ...(element instanceof HTMLDialogElement ? ['::backdrop'] : [])]
      for (const pseudo of pseudos) {
        const style = getComputedStyle(element, pseudo)
        const still = style.transitionDuration.split(',').every((duration) => Number.parseFloat(duration) === 0)
        if (!still || style.animationName !== 'none')
          found.push({
            element: `${element.outerHTML.slice(0, 120)}${pseudo ?? ''}`,
            problem: `transition-duration is ${style.transitionDuration} and animation-name is ${style.animationName}`,
          })
      }
    }
    return found
  })
}

/**
 * The elements matching `roots`, a selector for the root elements of components, that have an
 * outer margin. A component is placed by what it sits in, so its root has none. A dialog is
 * left out: it is in the top layer, where the browser centres it with `margin: auto` and
 * nothing is laid out around it. A page in which `roots` matches nothing is reported too: there
 * nothing was checked, and that is not a pass.
 */
export async function findOuterMargins(page: Page, roots: string): Promise<Finding[]> {
  return page.evaluate((selector) => {
    const found: Finding[] = []
    const matched = document.querySelectorAll(selector)
    if (matched.length === 0) found.push({ element: 'page', problem: `no component root was found: nothing matches ${selector}` })
    for (const element of matched) {
      if (element instanceof HTMLDialogElement) continue
      const style = getComputedStyle(element)
      const margin = [style.marginTop, style.marginRight, style.marginBottom, style.marginLeft]
      if (margin.some((side) => side !== '0px')) found.push({ element: element.outerHTML.slice(0, 120), problem: `the margin is ${margin.join(' ')}` })
    }
    return found
  }, roots)
}

/** The elements that share their `id` with an element before them in the page. */
export async function findRepeatedIds(page: Page): Promise<Finding[]> {
  return page.evaluate(() => {
    const seen = new Set<string>()
    const found: Finding[] = []
    for (const element of document.querySelectorAll('[id]')) {
      if (seen.has(element.id)) found.push({ element: element.outerHTML.slice(0, 120), problem: `the id "${element.id}" is already used in the page` })
      seen.add(element.id)
    }
    return found
  })
}
