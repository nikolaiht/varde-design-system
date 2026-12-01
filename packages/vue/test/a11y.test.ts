import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { expectNoAxeViolations } from './a11y'
import { tokenColour } from './tokens'

const html = document.documentElement

afterEach(() => {
  html.removeAttribute('data-theme')
})

/** The message the check fails with, or `undefined` when it passes. */
async function failureOf(check: Promise<void>): Promise<string | undefined> {
  return check.then(
    () => undefined,
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  )
}

test('passes markup that has no violations', async () => {
  await render({ template: '<button type="button">Betal nå</button>' })
  await expectNoAxeViolations()
})

test('fails with the theme, the rule, its help text and the HTML of the element', async () => {
  await render({ template: '<button type="button" class="unnamed"></button>' })
  const message = await failureOf(expectNoAxeViolations())
  expect(message).toContain('[light] button-name: Buttons must have discernible text')
  expect(message).toContain('[dark] button-name: Buttons must have discernible text')
  expect(message).toContain('<button type="button" class="unnamed"></button>')
})

test('checks the dark theme, not only the theme the page is in', async () => {
  // A fixed dark text colour: readable on the light surface, not on the dark one.
  await render({ template: '<p style="color: #23211c">Forfaller 14. desember</p>' })
  const message = await failureOf(expectNoAxeViolations())
  expect(message).toContain('[dark] color-contrast')
  expect(message).not.toContain('[light]')
})

test('checks the light theme when the page is dark', async () => {
  html.setAttribute('data-theme', 'dark')
  // A fixed light text colour: readable on the dark surface, not on the light one.
  await render({ template: '<p style="color: #cdc9bd">Forfaller 14. desember</p>' })
  const message = await failureOf(expectNoAxeViolations())
  expect(message).toContain('[light] color-contrast')
  expect(message).not.toContain('[dark]')
})

test('reads the colours a theme ends on, not the ones a transition passes through', async () => {
  // Without the wait, the dark run would read the light theme's text colour on the dark surface.
  await render({
    template: '<p style="color: var(--vd-color-text-subtle); transition: color 10s">Forfaller 14. desember</p>',
  })
  await expectNoAxeViolations()
})

test('hands the page back with its own colours, not on the way to them', async () => {
  const screen = await render({
    template: '<p style="color: var(--vd-color-text-subtle); transition: color 10s">Forfaller 14. desember</p>',
  })
  await expectNoAxeViolations()
  const text = screen.getByText('Forfaller 14. desember').element()
  expect(getComputedStyle(text).color).toBe(tokenColour('color-text-subtle'))
})

test('checks only the root it is given', async () => {
  const screen = await render({
    template: '<div><section><button type="button"></button></section><p>Ingen ubetalte fakturaer</p></div>',
  })
  await expectNoAxeViolations(screen.getByText('Ingen ubetalte fakturaer').element())
  expect(await failureOf(expectNoAxeViolations(screen.container))).toContain('button-name')
})

test('leaves a page without a theme without one', async () => {
  await render({ template: '<p>Ingen ubetalte fakturaer</p>' })
  await expectNoAxeViolations()
  expect(html.hasAttribute('data-theme')).toBe(false)
})

test('puts back the theme the page had', async () => {
  html.setAttribute('data-theme', 'dark')
  await render({ template: '<p>Ingen ubetalte fakturaer</p>' })
  await expectNoAxeViolations()
  expect(html.getAttribute('data-theme')).toBe('dark')
})

test('puts back the theme when it finds a violation', async () => {
  html.setAttribute('data-theme', 'light')
  await render({ template: '<button type="button"></button>' })
  expect(await failureOf(expectNoAxeViolations())).toBeDefined()
  expect(html.getAttribute('data-theme')).toBe('light')
})

test('puts back the theme when axe cannot run', async () => {
  const detached = document.createElement('div')
  expect(await failureOf(expectNoAxeViolations(detached))).toBeDefined()
  expect(html.hasAttribute('data-theme')).toBe(false)
})
