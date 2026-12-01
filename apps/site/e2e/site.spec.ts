import { loadRegistry } from '@varde/agent'
import { tokens } from '@varde/tokens'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
// The checks of the components, with their settings: the same axe rules, and the same reading of
// the console. A page of the site is held to what an example in the gallery is held to.
import { findAxeViolations, recordPageProblems } from '../../../packages/vue/e2e/checks'
import { rootSelectorOf } from '../../../packages/vue/e2e/gallery'

// The site as it is published: `playwright.config.ts` generates the static files and serves them.
// What a page must hold is read from the registry and the token list, never written out here, so
// a component, an example or a token that is added has to be on the site for these tests to pass.

const registry = loadRegistry()

const THEMES = ['light', 'dark'] as const

/**
 * The pages of this part of the site: the front page, the components and the tokens, and one for
 * each component. The pages of the eval results are checked in `evals.spec.ts`.
 */
const PAGES = ['/', '/components', '/tokens', ...registry.components.map((component) => `/components/${component.name}`)]

/** Text of the registry as the site shows it: what is between backticks is set as code, without them. */
const shown = (text: string): string => text.replaceAll('`', '')

/**
 * Loads a page and waits until it can be used and looks as it will: hydrated, with its typeface,
 * and with every example in its frame hydrated too.
 */
async function open(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await expect(page.locator('[data-hydrated]')).toBeVisible()
  for (const frame of await page.locator('iframe').all()) {
    await expect(frame.contentFrame().locator('main[data-hydrated]')).toBeAttached()
  }
  await page.evaluate(() => document.fonts.ready)
}

for (const theme of THEMES) {
  for (const path of PAGES) {
    test(`${path} in the ${theme} theme: no console problems, one h1, no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme })
      const problems = recordPageProblems(page)
      await open(page, path)
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page.locator('h1')).toBeVisible()
      // The frames of a page are part of what axe reads, so each example is checked where it is shown.
      expect(await findAxeViolations(page)).toEqual([])
      expect(problems).toEqual([])
    })
  }
}

for (const path of PAGES) {
  test(`${path} fits a phone: nothing scrolls the page sideways at 320 pixels`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await open(page, path)
    const { content, viewport } = await page.evaluate(() => ({
      content: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }))
    expect(content).toBeLessThanOrEqual(viewport)
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Site' })).toBeVisible()
  })
}

test('the navigation leads to every part of the site, and none of its links is dead', async ({ page, request }) => {
  await open(page, '/')
  const navigation = page.getByRole('navigation', { name: 'Site' })
  const links = { Home: '/', Components: '/components', Tokens: '/tokens', Evals: '/evals' }
  for (const [name, href] of Object.entries(links)) {
    await expect(navigation.getByRole('link', { name, exact: true })).toHaveAttribute('href', href)
    expect((await request.get(href)).status(), href).toBe(200)
  }
  await navigation.getByRole('link', { name: 'Tokens', exact: true }).click()
  await expect(page).toHaveURL('/tokens')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tokens')
  await expect(navigation.getByRole('link', { name: 'Tokens', exact: true })).toHaveAttribute('aria-current', 'page')
})

test('the skip link is the first stop and moves focus to the content', async ({ page }) => {
  await open(page, '/components')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
})

test('the component list has every component of the registry, with its purpose and a link to its page', async ({ page }) => {
  await open(page, '/components')
  for (const component of registry.components) {
    const link = page.locator('main').getByRole('link', { name: component.name, exact: true })
    await expect(link).toHaveAttribute('href', `/components/${component.name}`)
    await expect(page.locator('main')).toContainText(shown(component.purpose))
  }
})

for (const component of registry.components) {
  test(`/components/${component.name} says what the registry says, and shows every example with its source`, async ({ page }) => {
    await open(page, `/components/${component.name}`)
    const main = page.locator('main')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(component.name)
    await expect(main).toContainText(shown(component.purpose))
    await expect(main).toContainText(component.import)

    const section = (name: string) => main.locator('section').filter({ has: page.getByRole('heading', { level: 2, name, exact: true }) })

    const useWhen = section('When to use')
    for (const situation of component.useWhen) await expect(useWhen).toContainText(shown(situation))

    const avoidWhen = section('When not to use')
    for (const { situation, instead } of component.avoidWhen) {
      const row = avoidWhen.getByRole('row').filter({ hasText: shown(situation) })
      await expect(row).toContainText(shown(instead))
    }

    const props = section('Props').getByRole('table', { name: 'Props' })
    for (const prop of component.props) {
      // The row header holds the name, and says so when the prop is required.
      const row = props.getByRole('row').filter({ has: page.getByRole('rowheader').getByText(prop.name, { exact: true }) })
      await expect(row).toContainText(prop.type)
      await expect(row).toContainText(shown(prop.description))
      if (prop.default !== undefined) await expect(row).toContainText(prop.default)
      if (prop.guidance !== undefined) await expect(row).toContainText(shown(prop.guidance))
      if (prop.required) await expect(row).toContainText('Required')
    }

    const accessibility = section('Accessibility')
    for (const note of component.accessibility) await expect(accessibility).toContainText(shown(note))

    const examples = section('Examples')
    await expect(examples.locator('[data-example]')).toHaveCount(component.examples.length)
    for (const example of component.examples) {
      const shownExample = examples.locator(`[data-example="${example.file}"]`)
      await expect(shownExample.getByRole('heading', { level: 3, name: example.title, exact: true })).toBeVisible()
      await expect(shownExample).toContainText(shown(example.shows))
      // Rendered live: the frame holds the example, with a root element of the component in it.
      const frame = shownExample.locator('iframe')
      await expect(frame).toBeVisible()
      await expect(frame.contentFrame().locator(rootSelectorOf(component.name)).first()).toBeAttached()
      // Its source, to the letter.
      expect(await shownExample.locator('pre').textContent()).toBe(example.source)
    }
  })
}

test('an example that opens a dialog has room for it in its frame', async ({ page }) => {
  await open(page, '/components/VdDialog')
  const frame = page.locator('[data-example] iframe').first()
  const inside = frame.contentFrame()
  await inside.getByRole('button').first().click()
  const dialog = inside.getByRole('dialog')
  await expect(dialog).toBeVisible()
  // The whole dialog is in the frame: nothing of it has to be scrolled to.
  await expect
    .poll(async () => dialog.evaluate((element) => element.scrollHeight <= element.clientHeight && element.getBoundingClientRect().top >= 0))
    .toBe(true)
})

test('the tokens page has every token with its value in both themes and its purpose', async ({ page }) => {
  await open(page, '/tokens')
  const rows = page.locator('main').getByRole('row')
  for (const token of tokens) {
    const row = rows.filter({ has: page.getByRole('rowheader', { name: token.cssVar, exact: true }) })
    await expect(row).toHaveCount(1)
    await expect(row.getByRole('cell').nth(0)).toContainText(token.value.light)
    await expect(row.getByRole('cell').nth(1)).toContainText(token.value.dark)
    await expect(row.getByRole('cell').nth(2)).toContainText(token.description)
  }
})

test('the theme switch changes the theme, and the choice is kept across pages and in the examples', async ({ page }) => {
  const surface = tokens.find((token) => token.name === 'color-surface-default')!
  const backgroundOf = (target: Page) => target.evaluate(() => getComputedStyle(document.body).backgroundColor)
  /** A colour as the browser reports a computed one, so two ways of writing it can be compared. */
  const computed = (colour: string) =>
    page.evaluate((value) => {
      const probe = document.createElement('span')
      probe.style.color = value
      document.body.append(probe)
      const result = getComputedStyle(probe).color
      probe.remove()
      return result
    }, colour)

  await page.emulateMedia({ colorScheme: 'light' })
  await open(page, '/tokens')
  const html = page.locator('html')
  const themes = page.getByRole('radiogroup', { name: 'Theme' })
  await expect(themes.getByRole('radio', { name: 'System' })).toBeChecked()
  await expect(html).not.toHaveAttribute('data-theme')
  expect(await backgroundOf(page)).toBe(await computed(surface.value.light))

  await themes.getByRole('radio', { name: 'Dark' }).check()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  expect(await backgroundOf(page)).toBe(await computed(surface.value.dark))

  // Another page, loaded from the server: the choice is applied there, and in each example's frame.
  await open(page, '/components/VdButton')
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('iframe').first().contentFrame().locator('html')).toHaveAttribute('data-theme', 'dark')

  await open(page, '/tokens')
  await expect(themes.getByRole('radio', { name: 'Dark' })).toBeChecked()
  await themes.getByRole('radio', { name: 'Light' }).check()
  await expect(html).toHaveAttribute('data-theme', 'light')
  await themes.getByRole('radio', { name: 'System' }).check()
  await expect(html).not.toHaveAttribute('data-theme')
})
