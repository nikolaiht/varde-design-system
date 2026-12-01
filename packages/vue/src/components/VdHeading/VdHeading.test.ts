import { expect, onTestFinished, test } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { ref } from 'vue'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import VdHeading from './VdHeading.vue'

test('level sets the element, size sets the look', async () => {
  const screen = await render(VdHeading, { props: { level: 2, size: 'm' }, slots: { default: 'Fakturaer' } })
  const h = screen.getByRole('heading', { level: 2, name: 'Fakturaer' })
  await expect.element(h).toBeInTheDocument()
  expect(getComputedStyle(h.element()).fontSize).toBe('16px')
})

test('default size follows the level', async () => {
  const screen = await render(VdHeading, { props: { level: 1 }, slots: { default: 'Mine abonnement' } })
  expect(getComputedStyle(screen.getByRole('heading', { level: 1 }).element()).fontSize).toBe('40px')
})

test.each([
  [1, 'H1', '40px'],
  [2, 'H2', '32px'],
  [3, 'H3', '24px'],
  [4, 'H4', '18px'],
  [5, 'H5', '16px'],
  [6, 'H6', '16px'],
] as const)('level %i is an %s, %s unless a size is given', async (level, tagName, fontSize) => {
  const screen = await render(VdHeading, { props: { level }, slots: { default: 'Mine abonnement' } })
  const el = screen.getByRole('heading', { level }).element()
  expect(el.tagName).toBe(tagName)
  expect(getComputedStyle(el).fontSize).toBe(fontSize)
})

test.each([
  ['m', '16px'],
  ['l', '18px'],
  ['xl', '24px'],
  ['2xl', '32px'],
  ['3xl', '40px'],
] as const)('size %s is %s at any level', async (size, fontSize) => {
  const screen = await render(VdHeading, { props: { level: 6, size }, slots: { default: 'Mine abonnement' } })
  expect(getComputedStyle(screen.getByRole('heading', { level: 6 }).element()).fontSize).toBe(fontSize)
})

test('is bold, tightly set and without margin', async () => {
  const screen = await render(VdHeading, { props: { level: 1 }, slots: { default: 'Mine abonnement' } })
  const style = getComputedStyle(screen.getByRole('heading', { level: 1 }).element())
  expect(style.fontWeight).toBe('700')
  expect(style.lineHeight).toBe('48px')
  expect(style.marginBlockStart).toBe('0px')
  expect(style.marginBlockEnd).toBe('0px')
})

test('breaks a word that is wider than the space it has', async () => {
  const screen = await render({
    components: { VdHeading },
    template: '<div style="inline-size: 100px"><VdHeading :level="1">abonnementsendringsbekreftelse</VdHeading></div>',
  })
  const el = screen.getByRole('heading', { level: 1 }).element()
  expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth)
})

test('a word that does not fit is hyphenated by the language of the page, and broken anywhere only as the last resort', async () => {
  // The test page says its language, as a page that uses the component must: hyphenation follows it.
  expect(document.documentElement.lang).toBe('nb')
  const screen = await render(VdHeading, { props: { level: 2 }, slots: { default: 'Si opp abonnementet?' } })
  const style = getComputedStyle(screen.getByRole('heading').element())
  expect(style.hyphens).toBe('auto')
  expect(style.overflowWrap).toBe('break-word')
})

test('a heading takes no focus by itself: it has no tabindex and is not a stop for the Tab key', async () => {
  const screen = await render({
    components: { VdHeading },
    template: '<button>Før</button><VdHeading :level="2">Åpningstider</VdHeading><button>Etter</button>',
  })
  expect(screen.getByRole('heading').element().hasAttribute('tabindex')).toBe(false)
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Før' })).toHaveFocus()
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Etter' })).toHaveFocus()
})

test('focus() puts focus on the heading, which can hold it only until focus leaves', async () => {
  const heading = ref<InstanceType<typeof VdHeading> | null>(null)
  const screen = await render({
    components: { VdHeading },
    setup: () => ({ heading }),
    template: '<VdHeading ref="heading" :level="2">Vi ringer deg</VdHeading><button>Etter</button>',
  })
  const el = screen.getByRole('heading', { level: 2, name: 'Vi ringer deg' }).element() as HTMLElement
  heading.value!.focus()
  await expect.element(screen.getByRole('heading')).toHaveFocus()
  expect(el.getAttribute('tabindex')).toBe('-1')
  // Tab goes on from the heading to what follows it, and the heading is as it was.
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Etter' })).toHaveFocus()
  expect(el.hasAttribute('tabindex')).toBe(false)
  // And it can be given focus again.
  heading.value!.focus()
  await expect.element(screen.getByRole('heading')).toHaveFocus()
})

test('a window that loses focus leaves the heading able to take it back', async () => {
  const heading = ref<InstanceType<typeof VdHeading> | null>(null)
  const screen = await render({
    components: { VdHeading },
    setup: () => ({ heading }),
    template: '<VdHeading ref="heading" :level="2">Vi ringer deg</VdHeading>',
  })
  const el = screen.getByRole('heading').element()
  heading.value!.focus()
  await expect.element(screen.getByRole('heading')).toHaveFocus()
  // What a window that loses focus sends: `blur`, with the heading still the active element.
  el.dispatchEvent(new FocusEvent('blur'))
  expect(document.activeElement).toBe(el)
  expect(el.getAttribute('tabindex')).toBe('-1')
})

test('a tabindex the caller has set is kept when focus leaves', async () => {
  const heading = ref<InstanceType<typeof VdHeading> | null>(null)
  const screen = await render({
    components: { VdHeading },
    setup: () => ({ heading }),
    template: '<VdHeading ref="heading" :level="2" tabindex="-1">Vi ringer deg</VdHeading><button>Etter</button>',
  })
  heading.value!.focus()
  await expect.element(screen.getByRole('heading')).toHaveFocus()
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Etter' })).toHaveFocus()
  expect(screen.getByRole('heading').element().getAttribute('tabindex')).toBe('-1')
})

test('shows a focus ring when focus is moved to it from the keyboard, and none before', async () => {
  const heading = ref<InstanceType<typeof VdHeading> | null>(null)
  const screen = await render({
    components: { VdHeading },
    setup: () => ({ heading }),
    template: '<button @click="heading.focus()">Ring meg opp</button><VdHeading ref="heading" :level="2">Vi ringer deg</VdHeading>',
  })
  const el = screen.getByRole('heading').element()
  expect(getComputedStyle(el).outlineStyle).toBe('none')
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByRole('heading')).toHaveFocus()
  const style = getComputedStyle(el)
  expect(style.outlineStyle).toBe('solid')
  expect(style.outlineWidth).not.toBe('0px')
  // The ring is drawn outside the heading, and the heading still has no margin of its own.
  expect(Number.parseFloat(style.outlineOffset)).toBeGreaterThan(0)
  expect([style.marginBlockStart, style.marginBlockEnd, style.marginInlineStart, style.marginInlineEnd]).toEqual(['0px', '0px', '0px', '0px'])
})

test('the focus ring is an outline in forced colours too: nothing turns it off there', async () => {
  const heading = ref<InstanceType<typeof VdHeading> | null>(null)
  const screen = await render({
    components: { VdHeading },
    setup: () => ({ heading }),
    template: '<button @click="heading.focus()">Ring meg opp</button><VdHeading ref="heading" :level="2">Vi ringer deg</VdHeading>',
  })
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByRole('heading')).toHaveFocus()
  expect(getComputedStyle(screen.getByRole('heading').element()).outlineStyle).toBe('solid')
})

const examples = import.meta.glob('./examples/*.vue', { eager: true, import: 'default' })

test('the example that replaces its content moves focus to the heading of the new content', async () => {
  const screen = await render(examples['./examples/focus-after-content-changes.vue'])
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Ring meg opp' })).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByRole('heading', { level: 2, name: 'Vi ringer deg før kl. 16' })).toHaveFocus()
  await expect.element(screen.getByRole('button')).not.toBeInTheDocument()
})

testExamplesHaveNoAxeViolations(examples)
