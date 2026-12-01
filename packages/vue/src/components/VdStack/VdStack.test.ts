import { expect, onTestFinished, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import VdStack from './VdStack.vue'

test('lays out with the gap token', async () => {
  const screen = await render(VdStack, { props: { gap: 'l' }, slots: { default: '<span>a</span><span>b</span>' } })
  const el = screen.container.firstElementChild as HTMLElement
  expect(getComputedStyle(el).display).toBe('flex')
  expect(getComputedStyle(el).flexDirection).toBe('column')
  expect(getComputedStyle(el).rowGap).toBe('24px')
})

test('horizontal, wrapping, rendered as a list', async () => {
  const screen = await render(VdStack, { props: { as: 'ul', direction: 'horizontal', wrap: true }, slots: { default: '<li>a</li>' } })
  const el = screen.container.firstElementChild as HTMLElement
  expect(el.tagName).toBe('UL')
  expect(getComputedStyle(el).flexDirection).toBe('row')
  expect(getComputedStyle(el).flexWrap).toBe('wrap')
})

test('is a vertical div with a medium gap, stretched and packed at the start, when nothing is asked for', async () => {
  const screen = await render(VdStack, { slots: { default: '<span>a</span><span>b</span>' } })
  const el = screen.container.firstElementChild as HTMLElement
  const style = getComputedStyle(el)
  expect(el.tagName).toBe('DIV')
  expect(style.flexDirection).toBe('column')
  expect(style.rowGap).toBe('16px')
  expect(style.alignItems).toBe('stretch')
  expect(style.justifyContent).toBe('start')
  expect(style.flexWrap).toBe('nowrap')
})

test.each([
  ['2xs', '2px'],
  ['xs', '4px'],
  ['s', '8px'],
  ['m', '16px'],
  ['l', '24px'],
  ['xl', '32px'],
  ['2xl', '48px'],
  ['3xl', '64px'],
] as const)('gap %s is %s in both directions', async (gap, size) => {
  const screen = await render(VdStack, { props: { gap } })
  const style = getComputedStyle(screen.container.firstElementChild as HTMLElement)
  expect(style.rowGap).toBe(size)
  expect(style.columnGap).toBe(size)
})

test.each([
  ['start', 'start'],
  ['center', 'center'],
  ['end', 'end'],
  ['stretch', 'stretch'],
  ['baseline', 'baseline'],
] as const)('align %s', async (align, alignItems) => {
  const screen = await render(VdStack, { props: { align } })
  expect(getComputedStyle(screen.container.firstElementChild as HTMLElement).alignItems).toBe(alignItems)
})

test.each([
  ['start', 'start'],
  ['center', 'center'],
  ['end', 'end'],
  ['between', 'space-between'],
] as const)('justify %s', async (justify, justifyContent) => {
  const screen = await render(VdStack, { props: { justify } })
  expect(getComputedStyle(screen.container.firstElementChild as HTMLElement).justifyContent).toBe(justifyContent)
})

test('the gap is the whole distance between two children, whatever margins they bring', async () => {
  const screen = await render(VdStack, { props: { gap: 'l' }, slots: { default: '<p>Mobil</p><p>Bredbånd</p>' } })
  const first = screen.getByText('Mobil').element().getBoundingClientRect()
  const second = screen.getByText('Bredbånd').element().getBoundingClientRect()
  expect(second.top - first.bottom).toBe(24)
})

test('as a list it has no indent, no markers and no extra space between items, and is still a list', async () => {
  const screen = await render(VdStack, {
    props: { as: 'ul', direction: 'horizontal', gap: 's' },
    slots: { default: '<li>Mobil</li><li>Bredbånd</li>' },
  })
  const list = screen.getByRole('list')
  const style = getComputedStyle(list.element())
  expect(style.paddingInlineStart).toBe('0px')
  expect(style.marginBlockStart).toBe('0px')
  expect(style.listStyleType).toBe('none')
  await expect.element(list).toHaveAttribute('role', 'list')

  const first = screen.getByText('Mobil').element().getBoundingClientRect()
  const second = screen.getByText('Bredbånd').element().getBoundingClientRect()
  expect(second.top).toBe(first.top)
  expect(second.left - first.right).toBe(8)
})

test('a margin a child sets with a class of its own wins over the reset, wherever its stylesheet sits', async () => {
  // Put first in the document, so it wins by specificity and not by coming later.
  const sheet = document.createElement('style')
  sheet.textContent = '.probe-pushed { margin-inline-start: 40px }'
  document.head.prepend(sheet)
  onTestFinished(() => sheet.remove())

  const screen = await render(VdStack, {
    props: { direction: 'horizontal' },
    slots: { default: '<span>Mobil</span><span class="probe-pushed">Bredbånd</span>' },
  })
  expect(getComputedStyle(screen.getByText('Bredbånd').element()).marginInlineStart).toBe('40px')
  expect(getComputedStyle(screen.getByText('Mobil').element()).marginInlineStart).toBe('0px')
})

test('the reset is less specific than a class and more specific than an element selector', () => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules])
  const reset = rules.filter((rule) => rule instanceof CSSStyleRule && rule.selectorText.includes(':where(.vd-stack) >'))
  expect(reset.map((rule) => (rule as CSSStyleRule).selectorText)).toEqual([
    ':where(.vd-stack) > :not(html):not(head):not(body)',
  ])
})

test('a role the caller gives wins over the list role', async () => {
  const screen = await render(VdStack, { props: { as: 'ul' }, attrs: { role: 'tablist' } })
  expect(screen.container.firstElementChild?.getAttribute('role')).toBe('tablist')
})

test('states no role on an element that is not a list', async () => {
  const screen = await render(VdStack, { props: { as: 'section' } })
  expect(screen.container.firstElementChild?.hasAttribute('role')).toBe(false)
})

testExamplesHaveNoAxeViolations(import.meta.glob('./examples/*.vue', { eager: true, import: 'default' }))
