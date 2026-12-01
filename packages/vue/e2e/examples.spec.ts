import { expect, test } from '@playwright/test'
import {
  findAxeViolations,
  findFocusNotVisible,
  findMissingBorders,
  findMotion,
  findOuterMargins,
  findReflowFailures,
  findRepeatedIds,
  findUndersizedTargets,
  recordPageProblems,
  TAB_KEY,
} from './checks'
import type { Finding } from './checks'
import { COMPONENT_ROOTS, EXAMPLE_IDS, showExample } from './gallery'

/*
 * The whole-system checks: every example file of every component, shown alone by the gallery,
 * in Chromium, Firefox and WebKit. A failure here is a defect in a component. The fix goes in
 * the component, not in the check. What each check looks for is in `checks.ts`.
 */

/**
 * The targets a person has decided the Essential exception to target size for: by example id,
 * a selector for the target, with the reason beside it. Empty: no example needs it.
 */
const ESSENTIAL: Record<string, string> = {}

// An uncaught error, or an error or a warning in the console, fails the test it happens in,
// whatever the test was about: Vue reports a component it could not resolve as a warning.
const problemsOf = new WeakMap<object, Finding[]>()
test.beforeEach(({ page }) => {
  problemsOf.set(page, recordPageProblems(page))
})
test.afterEach(({ page }) => {
  expect(problemsOf.get(page)).toEqual([])
})

test('the gallery publishes every example file, and only those', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('main')).toBeVisible()
  const published = await page.evaluate(() => (window as unknown as { __VD_EXAMPLES__: string[] }).__VD_EXAMPLES__)
  expect(EXAMPLE_IDS).not.toEqual([])
  expect([...published].sort()).toEqual(EXAMPLE_IDS)
  // The front page lists them all, each as a link to the example alone.
  await expect(page.locator('main a')).toHaveCount(EXAMPLE_IDS.length)
})

for (const id of EXAMPLE_IDS) {
  test(`${id}: no axe violations in light and dark`, async ({ page }) => {
    const surfaces = new Set<string>()
    for (const theme of ['light', 'dark'] as const) {
      await showExample(page, id, theme)
      // The theme asked for is the one in effect before axe measures anything: the page has
      // that colour scheme, and the surface token has a value of its own in each theme.
      const { scheme, surface } = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement)
        return { scheme: style.colorScheme, surface: style.getPropertyValue('--vd-color-surface-default').trim() }
      })
      expect(scheme).toBe(theme)
      expect(surface).not.toBe('')
      surfaces.add(surface)
      expect(await findAxeViolations(page), theme).toEqual([])
    }
    expect(surfaces.size).toBe(2)
  })

  test(`${id}: every target is at least 24 by 24 CSS pixels`, async ({ page }) => {
    await showExample(page, id)
    expect(await findUndersizedTargets(page, { essential: ESSENTIAL[id] ?? null })).toEqual([])
  })

  test(`${id}: reflows at 320 CSS pixels`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await showExample(page, id)
    expect(await findReflowFailures(page)).toEqual([])
  })

  /*
   * What Playwright emulates is the media feature: "Emulates `'forced-colors'` media feature,
   * supported values are `'active'` and `'none'`" (`page.emulateMedia`, playwright-core 1.65.1,
   * types/types.d.ts). The checks read outline and border styles under that media feature, in
   * every engine, and the test first makes sure the engine reports the feature as active. They
   * do not look at colours: whether an engine also replaces the colours while emulating is not
   * something they rest on.
   */
  test(`${id}: keeps focus visible in forced colours`, async ({ page, browserName }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await showExample(page, id)
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true)
    expect(await findMissingBorders(page)).toEqual([])
    expect(await findFocusNotVisible(page, TAB_KEY[browserName])).toEqual([])
  })

  test(`${id}: no motion when reduced motion is asked for`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await showExample(page, id)
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true)
    expect(await findMotion(page)).toEqual([])
  })

  test(`${id}: no component root has an outer margin`, async ({ page }) => {
    await showExample(page, id)
    expect(await findOuterMargins(page, COMPONENT_ROOTS)).toEqual([])
  })

  test(`${id}: no two elements have the same id`, async ({ page }) => {
    await showExample(page, id)
    expect(await findRepeatedIds(page)).toEqual([])
  })
}

test('an example that is not there fails to show, and so does one whose component did not render', async ({ page }) => {
  await expect(showExample(page, 'VdButton/finnes-ikke')).rejects.toThrow()
  // The example is there, but it is not an example of the component the id names.
  await expect(showExample(page, 'VdCard/variants')).rejects.toThrow()
})
