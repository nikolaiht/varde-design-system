import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/* What the checks need to know about the gallery: which examples there are, and how to show one. */

const COMPONENTS_DIRECTORY = fileURLToPath(new URL('../src/components', import.meta.url))

/** The name of every component that has examples, read from the component directories: `VdTextField`. */
export const COMPONENTS = readdirSync(COMPONENTS_DIRECTORY)
  .filter((component) => existsSync(join(COMPONENTS_DIRECTORY, component, 'examples')))
  .sort()

/**
 * The id of every example, as `<VdName>/<kebab-name>`. Playwright Test has to know the tests
 * before a browser is started, so the ids are read from the files, and a test checks that they
 * are the ones the gallery publishes in `window.__VD_EXAMPLES__`.
 */
export const EXAMPLE_IDS = COMPONENTS.flatMap((component) =>
  readdirSync(join(COMPONENTS_DIRECTORY, component, 'examples'))
    .filter((file) => file.endsWith('.vue'))
    .map((file) => `${component}/${file.slice(0, -'.vue'.length)}`),
).sort()

/** The selector of a component's root element, from its name: `VdTextField` is `.vd-text-field`. */
export function rootSelectorOf(component: string): string {
  return `.${component.replace(/(?<!^)[A-Z]/g, (letter) => `-${letter}`).toLowerCase()}`
}

/** A selector for the root element of any component. */
export const COMPONENT_ROOTS = COMPONENTS.map(rootSelectorOf).join(', ')

/** The examples whose content appears only after their first button is pressed. */
function isOpenedByItsFirstButton(id: string): boolean {
  return id.startsWith('VdDialog/') || id === 'VdAlert/announced-politely' || id === 'VdAlert/announced-assertively'
}

/**
 * Shows one example alone and brings it to the state the checks look at: the typeface loaded,
 * what a button opens opened, and the transitions that started on the way ended. It fails when
 * the page does not hold a root element of the component the id names: an id the gallery does
 * not know, or an example that rendered nothing, would otherwise pass every check.
 */
export async function showExample(page: Page, id: string, theme?: 'light' | 'dark'): Promise<void> {
  await page.goto(`/?example=${id}${theme ? `&theme=${theme}` : ''}`)
  const main = page.locator('main')
  await expect(main).toBeVisible()
  await expect(main.locator(rootSelectorOf(id.split('/')[0]!)).first()).toBeAttached()
  if (isOpenedByItsFirstButton(id)) {
    await main.locator('button').first().press('Enter')
    if (id.startsWith('VdDialog/')) await expect(page.locator('dialog[open]')).toBeVisible()
    else await expect(page.locator('.vd-alert__box')).toBeVisible()
  }
  await page.evaluate(async () => {
    await document.fonts.ready
    for (const animation of document.getAnimations()) if (animation instanceof CSSTransition) animation.finish()
  })
}
