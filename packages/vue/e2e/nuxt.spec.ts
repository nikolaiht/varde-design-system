import { expect, test } from '@playwright/test'
import { COMPONENTS, rootSelectorOf } from './gallery'

// The package as an application gets it: the fixture Nuxt application in
// `test/fixtures/nuxt-app` installs the built `@varde/vue`, lists `@varde/vue/nuxt` as a module
// and uses every component on its page without importing one. `playwright.nuxt.config.ts` builds
// it for production and serves the build.

test('components are auto-imported and server-rendered', async ({ request }) => {
  const html = await (await request.get('/')).text()
  expect(html).toContain('vd-button')
  expect(html).toContain('vd-text-field')
  // The root class as a whole class name: `vd-text` is not found in `vd-text-field`.
  for (const component of COMPONENTS) {
    const root = rootSelectorOf(component).slice(1)
    expect(html, component).toMatch(new RegExp(`class="(?:[^"]*\\s)?${root}(?:\\s[^"]*)?"`))
  }
})

test('hydrates without a mismatch', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (m) => {
    if (/hydration|mismatch/i.test(m.text()) || m.type() === 'warning' || m.type() === 'error') problems.push(m.text())
  })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.goto('/')
  // The page sets this when it has mounted. A click before then is on markup nothing listens to.
  await expect(page.locator('main[data-hydrated]')).toBeVisible()
  await page.getByRole('button', { name: 'Åpne' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(problems).toEqual([])
})

// Vue compares classes, styles, boolean attributes and the HTML attributes it knows by name
// (`id`, `for`, `title`, ...) when it hydrates. It does not compare `aria-*` attributes, and the
// components tie labels, descriptions and errors together with those. So they are compared here:
// what the server sent against what the page holds once it has hydrated.
test('the aria attributes are the same after hydration as in the server markup', async ({ page, request }) => {
  const html = await (await request.get('/')).text()
  await page.goto('/')
  await expect(page.locator('main[data-hydrated]')).toBeVisible()
  const { served, hydrated } = await page.evaluate((serverHtml) => {
    const ariaAttributes = (root: Document): string[] =>
      [...root.querySelectorAll('main, main *')].flatMap((element) =>
        [...element.attributes]
          .filter((attribute) => attribute.name.startsWith('aria-') || attribute.name === 'role')
          .map((attribute) => `${element.tagName.toLowerCase()} ${attribute.name}="${attribute.value}"`),
      )
    return {
      served: ariaAttributes(new DOMParser().parseFromString(serverHtml, 'text/html')),
      hydrated: ariaAttributes(document),
    }
  }, html)
  expect(served.length).toBeGreaterThan(0)
  expect(hydrated).toEqual(served)
})

test('the token stylesheet is applied', async ({ page }) => {
  await page.goto('/')
  const value = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--vd-space-m').trim(),
  )
  expect(value).toBe('1rem')
})

test('the stylesheets are loaded in order: tokens, base styles, components', async ({ request }) => {
  const html = await (await request.get('/')).text()
  const hrefs = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]!)
  const css = (await Promise.all(hrefs.map(async (href) => (await request.get(href)).text()))).join('\n')
  const tokens = css.indexOf('--vd-space-m:')
  const base = css.indexOf('@font-face')
  const components = css.indexOf('.vd-visually-hidden')
  expect(tokens).toBeGreaterThan(-1)
  expect(base).toBeGreaterThan(tokens)
  expect(components).toBeGreaterThan(base)
})

test('the page says it is in Norwegian bokmål', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'nb')
})
