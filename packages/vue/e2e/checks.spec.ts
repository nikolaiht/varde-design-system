import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  findFocusNotVisible,
  findMissingBorders,
  findOuterMargins,
  findReflowFailures,
  findUndersizedTargets,
  recordPageProblems,
  TAB_KEY,
} from './checks'

/*
 * The checks checked: each is given a small page that is wrong in the way the check is about,
 * and must report it, and a page that is right, and must report nothing. A check that cannot
 * fail is not evidence of anything. The broken pages live here, not in the gallery.
 */

const LONG_WORD = 'abonnementsendringsbekreftelsesmeldingsmottakerregister'

async function narrow(page: Page, body: string): Promise<void> {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.setContent(`<!doctype html><html lang="nb"><body style="margin: 0">${body}</body></html>`)
}

const elements = (findings: { element: string }[]): string[] => findings.map((finding) => finding.element)

test.describe('page problems', () => {
  test('an uncaught error, a console error and a console warning are each recorded', async ({ page }) => {
    const problems = recordPageProblems(page)
    await page.setContent(`<script>console.error('feil'); console.warn('advarsel'); setTimeout(() => { throw new Error('kastet') })</script>`)
    await expect.poll(() => problems.map((finding) => finding.problem)).toEqual([
      'console error: feil',
      'console warning: advarsel',
      'uncaught error: kastet',
    ])
  })

  test('a page that logs and does nothing wrong records nothing', async ({ page }) => {
    const problems = recordPageProblems(page)
    await page.setContent(`<script>console.log('hei'); console.info('info')</script><p>Tekst</p>`)
    await expect(page.locator('p')).toBeVisible()
    expect(problems).toEqual([])
  })
})

test.describe('reflow', () => {
  test('a page that fits reports nothing', async ({ page }) => {
    await narrow(page, `<p>Kort tekst <span>med et <a href="#a">innskudd</a></span> som får plass.</p><input value="${LONG_WORD}${LONG_WORD}">`)
    expect(await findReflowFailures(page)).toEqual([])
  })

  test('a long word that sticks out of its own box is reported, though the page does not scroll', async ({ page }) => {
    await narrow(page, `<p id="smal" style="inline-size: 120px">${LONG_WORD.slice(0, 24)}</p>`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    expect(elements(await findReflowFailures(page)).join()).toContain('id="smal"')
  })

  test('a long word inside a scroll container is reported', async ({ page }) => {
    await narrow(page, `<div id="ruller" style="inline-size: 200px; overflow: auto"><p>${LONG_WORD}</p></div>`)
    expect(elements(await findReflowFailures(page)).join()).toContain('id="ruller"')
  })

  test('a long word clipped by its container is reported', async ({ page }) => {
    await narrow(page, `<div id="klippet" style="inline-size: 200px; overflow: hidden"><p>${LONG_WORD}</p></div>`)
    expect(elements(await findReflowFailures(page)).join()).toContain('id="klippet"')
  })

  test('a long word in an open modal dialog is reported', async ({ page }) => {
    await narrow(page, `<dialog id="dialog" style="inline-size: 240px; overflow: auto"><p>${LONG_WORD}</p><button>Lukk</button></dialog>`)
    await page.evaluate(() => (document.getElementById('dialog') as HTMLDialogElement).showModal())
    expect(elements(await findReflowFailures(page)).join()).toContain('id="dialog"')
  })

  test('a box that starts to the left of the viewport is reported', async ({ page }) => {
    await narrow(page, `<div id="venstre" style="margin-inline-start: -40px">Tekst</div>`)
    expect(elements(await findReflowFailures(page)).join()).toContain('id="venstre"')
  })

  test('text that is hidden from sight on purpose is not reported', async ({ page }) => {
    await narrow(
      page,
      `<button>Lagre<span style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap">${LONG_WORD}</span></button>`,
    )
    expect(await findReflowFailures(page)).toEqual([])
  })
})

test.describe('borders in forced colours', () => {
  test('controls with a drawn border report nothing', async ({ page }) => {
    await page.setContent(
      `<button>a</button><input><select><option>a</option></select><textarea></textarea><a class="vd-button" href="#" style="border: 1px solid">a</a>`,
    )
    expect(await findMissingBorders(page)).toEqual([])
  })

  test('a border with a style and no width is reported', async ({ page }) => {
    await page.setContent(`<button id="null" style="border: 0 solid">a</button>`)
    expect(elements(await findMissingBorders(page)).join()).toContain('id="null"')
  })

  test('a link drawn as a button, a select and a textarea without a border are reported', async ({ page }) => {
    await page.setContent(
      `<a id="lenke" class="vd-button" href="#" style="border: none">a</a><select id="velg" style="border: none"><option>a</option></select><textarea id="tekst" style="border-width: 0"></textarea>`,
    )
    const found = elements(await findMissingBorders(page)).join()
    for (const id of ['lenke', 'velg', 'tekst']) expect(found).toContain(`id="${id}"`)
  })
})

test.describe('target size', () => {
  const SMALL = 'font-size: 12px; line-height: 14px'

  test('a small link in a sentence is let through as inline', async ({ page }) => {
    await page.setContent(`<p style="${SMALL}">Les <a href="#a">vilkårene</a> og <a href="#b">prisene</a> før du bestiller.</p>`)
    expect(await findUndersizedTargets(page)).toEqual([])
  })

  test('small links each on a line of their own are not inline, though a heading shares their block', async ({ page }) => {
    await page.setContent(
      `<div style="${SMALL}"><h2>Abonnement</h2><a id="en" href="#a">Vilkår</a><br><a id="to" href="#b">Priser</a></div>`,
    )
    const found = elements(await findUndersizedTargets(page)).join()
    expect(found).toContain('id="en"')
    expect(found).toContain('id="to"')
  })

  test('a small button with nothing near it is let through as spaced, and two side by side are not', async ({ page }) => {
    const button = 'inline-size: 16px; block-size: 16px; padding: 0; border: 1px solid; vertical-align: top'
    await page.setContent(`<button style="${button}"></button>`)
    expect(await findUndersizedTargets(page)).toEqual([])
    await page.setContent(`<button style="${button}"></button><button style="${button}"></button>`)
    expect(await findUndersizedTargets(page)).toHaveLength(2)
  })
})

test.describe('outer margin', () => {
  test('a root without a margin reports nothing', async ({ page }) => {
    await page.setContent(`<div class="vd-card">a</div>`)
    expect(await findOuterMargins(page, '.vd-card, .vd-text')).toEqual([])
  })

  test('a root with a margin is reported', async ({ page }) => {
    await page.setContent(`<div id="marg" class="vd-card" style="margin-block-end: 8px">a</div>`)
    expect(elements(await findOuterMargins(page, '.vd-card, .vd-text')).join()).toContain('id="marg"')
  })

  test('a page with no root at all is reported: nothing was checked', async ({ page }) => {
    await page.setContent(`<div class="card" style="margin: 8px">a</div>`)
    expect(await findOuterMargins(page, '.vd-card, .vd-text')).toHaveLength(1)
  })
})

test.describe('visible focus', () => {
  const RING = 'button:focus-visible { outline: 3px solid }'

  test('a button with a ring of its own reports nothing', async ({ page, browserName }) => {
    await page.setContent(`<style>${RING}</style><button>a</button><button>b</button>`)
    expect(await findFocusNotVisible(page, TAB_KEY[browserName])).toEqual([])
  })

  test('a button without a ring is reported', async ({ page, browserName }) => {
    await page.setContent(`<style>${RING} #uten:focus-visible { outline: none }</style><button>a</button><button id="uten">b</button>`)
    expect(elements(await findFocusNotVisible(page, TAB_KEY[browserName]))).toEqual(['<button id="uten">b</button>'])
  })

  test('a ring that an ancestor gains when the button takes focus counts', async ({ page, browserName }) => {
    await page.setContent(
      `<style>button:focus-visible { outline: none } div:has(button:focus-visible) { outline: 3px solid }</style><div><button>a</button></div><div><button>b</button></div>`,
    )
    expect(await findFocusNotVisible(page, TAB_KEY[browserName])).toEqual([])
  })

  test('an outline an ancestor has anyway does not count', async ({ page, browserName }) => {
    await page.setContent(
      `<style>button:focus-visible { outline: none } div { outline: 3px solid }</style><div><button id="en">a</button></div><div><button id="to">b</button></div>`,
    )
    expect(await findFocusNotVisible(page, TAB_KEY[browserName])).toHaveLength(2)
  })
})
