import { expect, onTestFinished, test, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { ref } from 'vue'
import { takeConsoleCalls } from '../../../test/console'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import { tokenColour } from '../../../test/tokens'
import VdCard from './VdCard.vue'

test('renders the element and heading level asked for', async () => {
  const screen = await render(VdCard, { props: { as: 'article', heading: 'Varde 15 GB', headingLevel: 3 }, slots: { default: '399 kr i måneden' } })
  expect(screen.container.firstElementChild!.tagName).toBe('ARTICLE')
  await expect.element(screen.getByRole('heading', { level: 3, name: 'Varde 15 GB' })).toBeVisible()
})

test('is a div by default, with no heading, no link and no footer when none is given', async () => {
  const screen = await render(VdCard, { slots: { default: '399 kr i måneden' } })
  const card = screen.container.firstElementChild!
  expect(card.tagName).toBe('DIV')
  expect(card.textContent.trim()).toBe('399 kr i måneden')
  expect(screen.getByRole('heading').elements()).toHaveLength(0)
  expect(screen.getByRole('link').elements()).toHaveLength(0)
  expect(card.querySelector('.vd-card__footer')).toBeNull()
})

test('the heading has the size l whatever its level', async () => {
  const screen = await render(VdCard, { props: { heading: 'Varde 15 GB', headingLevel: 2 } })
  expect(screen.getByRole('heading', { level: 2 }).element().classList).toContain('vd-heading--size-l')
})

test('as a link it exposes exactly one link, named by the heading', async () => {
  const screen = await render(VdCard, { props: { heading: 'Varde 15 GB', headingLevel: 2, href: '/abonnement/1' }, slots: { default: '6,2 av 15 GB brukt' } })
  expect(screen.getByRole('link').elements()).toHaveLength(1)
  await expect.element(screen.getByRole('link', { name: 'Varde 15 GB' })).toHaveAttribute('href', '/abonnement/1')
})

test('a click anywhere on a linked card reaches the link', async () => {
  onTestFinished(() => history.replaceState(null, '', location.pathname + location.search))
  const screen = await render(VdCard, { props: { heading: 'Varde 15 GB', headingLevel: 2, href: '#abonnement' }, slots: { default: '6,2 av 15 GB brukt' } })
  // The click lands on the link's stretched area, which lies over the text. That is the point,
  // and it is why the check that the text itself receives the click is switched off.
  const text = screen.getByText('6,2 av 15 GB brukt')
  const box = text.element().getBoundingClientRect()
  expect(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)).toBe(screen.getByRole('link').element())
  await text.click({ force: true })
  expect(location.hash).toBe('#abonnement')
})

test('a button in the footer of a linked card is still reachable', async () => {
  onTestFinished(() => history.replaceState(null, '', location.pathname + location.search))
  const onClick = vi.fn()
  const screen = await render({
    components: { VdCard },
    setup: () => ({ onClick }),
    template: '<VdCard heading="Varde 15 GB" :heading-level="2" href="#x"><template #footer><button @click="onClick">Fyll på</button></template></VdCard>',
  })
  await screen.getByRole('button', { name: 'Fyll på' }).click()
  expect(onClick).toHaveBeenCalledOnce()
  expect(location.hash).toBe('')
})

test('empty space in the footer of a linked card still reaches the link, and the button beside it still works', async () => {
  onTestFinished(() => history.replaceState(null, '', location.pathname + location.search))
  const onClick = vi.fn()
  const screen = await render({
    components: { VdCard },
    setup: () => ({ onClick }),
    template: '<VdCard heading="Varde 15 GB" :heading-level="2" href="#fot"><template #footer><button @click="onClick">Fyll på</button></template></VdCard>',
  })
  const footer = screen.container.querySelector('.vd-card__footer')!
  const box = footer.getBoundingClientRect()
  const button = screen.getByRole('button', { name: 'Fyll på' })
  // The point is in the footer row and well clear of the button, which sits at its start.
  const position = { x: box.width - 4, y: box.height / 2 }
  expect(box.width - 4).toBeGreaterThan(button.element().getBoundingClientRect().right - box.x)
  expect(document.elementFromPoint(box.x + position.x, box.y + position.y)).toBe(screen.getByRole('link').element())
  await button.click()
  expect(onClick).toHaveBeenCalledOnce()
  expect(location.hash).toBe('')
  await page.elementLocator(footer).click({ position, force: true })
  expect(location.hash).toBe('#fot')
  expect(onClick).toHaveBeenCalledOnce()
})

test('has a border of its own and no outer margin, on both surfaces, and is raised by default', async () => {
  const screen = await render({
    components: { VdCard },
    template: '<VdCard data-testid="default">a</VdCard><VdCard surface="raised" data-testid="raised">b</VdCard><VdCard surface="subtle" data-testid="subtle">c</VdCard>',
  })
  const style = (id: string) => getComputedStyle(screen.getByTestId(id).element())
  expect(screen.getByTestId('default').element().className).toContain('vd-card--surface-raised')
  expect(screen.getByTestId('subtle').element().className).toContain('vd-card--surface-subtle')
  expect(style('raised').backgroundColor).toBe(tokenColour('color-surface-raised'))
  for (const id of ['default', 'subtle']) {
    expect(style(id).borderTopStyle).toBe('solid')
    expect(style(id).borderTopColor).toBe(tokenColour('color-border-default'))
    expect(style(id).margin).toBe('0px')
  }
  expect(style('default').backgroundColor).toBe(tokenColour('color-surface-raised'))
  expect(style('subtle').backgroundColor).toBe(tokenColour('color-surface-subtle'))
})

test('on keyboard focus the ring is drawn around the whole card, outside it, and not around the link', async () => {
  const screen = await render(VdCard, { props: { heading: 'Varde 15 GB', headingLevel: 2, href: '#x' }, slots: { default: '6,2 av 15 GB brukt' } })
  const card = getComputedStyle(screen.container.firstElementChild!)
  expect(card.outlineStyle).toBe('none')
  await userEvent.tab()
  await expect.element(screen.getByRole('link')).toHaveFocus()
  expect(card.outlineStyle).toBe('solid')
  expect(card.outlineColor).toBe(tokenColour('color-border-focus'))
  expect(Number.parseFloat(card.outlineWidth)).toBeGreaterThan(0)
  expect(Number.parseFloat(card.outlineOffset)).toBeGreaterThan(0)
  expect(getComputedStyle(screen.getByRole('link').element()).outlineStyle).toBe('none')
})

test('focus on a control in the footer does not draw the ring around the card', async () => {
  const screen = await render({
    components: { VdCard },
    template: '<VdCard heading="Varde 15 GB" :heading-level="2" href="#x"><template #footer><button>Fyll på</button></template></VdCard>',
  })
  await userEvent.tab()
  await userEvent.tab()
  await expect.element(screen.getByRole('button')).toHaveFocus()
  expect(getComputedStyle(screen.container.firstElementChild!).outlineStyle).toBe('none')
})

test('in forced colours the card keeps its border, and the focus ring around it', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  const screen = await render({
    components: { VdCard },
    template: `
      <VdCard heading="Varde 15 GB" :heading-level="2" href="#x">6,2 av 15 GB brukt</VdCard>
      <span style="background-color: Canvas">Systemfarge</span>
    `,
  })
  const canvas = getComputedStyle(screen.getByText('Systemfarge').element()).backgroundColor
  const card = getComputedStyle(screen.container.firstElementChild!)
  expect(card.borderTopStyle).toBe('solid')
  expect(Number.parseFloat(card.borderTopWidth)).toBeGreaterThan(0)
  expect(card.borderTopColor).not.toBe(canvas)
  await userEvent.tab()
  await expect.element(screen.getByRole('link')).toHaveFocus()
  expect(card.outlineStyle).toBe('solid')
  expect(Number.parseFloat(card.outlineWidth)).toBeGreaterThan(0)
  expect(card.outlineColor).not.toBe(canvas)
})

test('a word longer than the room there is breaks, and nothing sticks out of what it sits in', async () => {
  const screen = await render({
    components: { VdCard },
    template: `
      <div data-testid="narrow" style="inline-size: 160px">
        <VdCard heading="Din abonnementsendringsbekreftelse" :heading-level="2">
          Vi har sendt en abonnementsendringsbekreftelse.
          <template #footer>Gjelder abonnementsendringsbekreftelsen.</template>
        </VdCard>
      </div>
    `,
  })
  const narrow = screen.getByTestId('narrow').element()
  expect(narrow.scrollWidth).toBeLessThanOrEqual(narrow.clientWidth)
})

test('the content is hyphenated before a word is broken', async () => {
  const screen = await render(VdCard, { props: { heading: 'Varde 15 GB', headingLevel: 2 }, slots: { default: '<p>399 kr i måneden</p>' } })
  expect(getComputedStyle(screen.getByText('399 kr i måneden').element()).hyphens).toBe('auto')
})

test('the heading of a card takes no focus by itself: it has no tabindex and is no stop for the Tab key', async () => {
  const screen = await render({
    components: { VdCard },
    template: '<button>Før</button><VdCard heading="Reparasjon" :heading-level="2">Klar til henting</VdCard><button>Etter</button>',
  })
  expect(screen.getByRole('heading').element().hasAttribute('tabindex')).toBe(false)
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Før' })).toHaveFocus()
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Etter' })).toHaveFocus()
})

test('focus() puts focus on the heading of the card, which can hold it only until focus leaves', async () => {
  const card = ref<InstanceType<typeof VdCard> | null>(null)
  const screen = await render({
    components: { VdCard },
    setup: () => ({ card }),
    template: '<VdCard ref="card" heading="Reparasjon" :heading-level="3">Klar til henting</VdCard><button>Etter</button>',
  })
  const el = screen.getByRole('heading', { level: 3, name: 'Reparasjon' }).element()
  card.value!.focus()
  await expect.element(screen.getByRole('heading')).toHaveFocus()
  expect(el.getAttribute('tabindex')).toBe('-1')
  // Tab goes on from the heading to what follows it, and the heading is as it was.
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Etter' })).toHaveFocus()
  expect(el.hasAttribute('tabindex')).toBe(false)
  // And it can be given focus again.
  card.value!.focus()
  await expect.element(screen.getByRole('heading')).toHaveFocus()
})

test('focus() on a linked card puts focus on the heading, not on the link in it, and Tab goes on to the link', async () => {
  const card = ref<InstanceType<typeof VdCard> | null>(null)
  const screen = await render({
    components: { VdCard },
    setup: () => ({ card }),
    template: '<VdCard ref="card" heading="Reparasjon" :heading-level="2" href="#x">Klar til henting</VdCard>',
  })
  card.value!.focus()
  await expect.element(screen.getByRole('heading')).toHaveFocus()
  await userEvent.tab()
  await expect.element(screen.getByRole('link', { name: 'Reparasjon' })).toHaveFocus()
})

test('shows a focus ring around the heading when focus is moved to it from the keyboard, and none before', async () => {
  const card = ref<InstanceType<typeof VdCard> | null>(null)
  const screen = await render({
    components: { VdCard },
    setup: () => ({ card }),
    template:
      '<VdCard ref="card" heading="Reparasjon" :heading-level="2">Klar til henting<template #footer><button @click="card.focus()">Jeg har hentet den</button></template></VdCard>',
  })
  const el = screen.getByRole('heading').element()
  expect(getComputedStyle(el).outlineStyle).toBe('none')
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByRole('heading')).toHaveFocus()
  const style = getComputedStyle(el)
  expect(style.outlineStyle).toBe('solid')
  expect(style.outlineWidth).not.toBe('0px')
  expect(Number.parseFloat(style.outlineOffset)).toBeGreaterThan(0)
  // The ring is the heading's: the ring around the whole card is for the link of a linked card.
  expect(getComputedStyle(screen.container.firstElementChild!).outlineStyle).toBe('none')
})

test('focus() on a card with no heading moves no focus, and warns in development', async () => {
  const card = ref<InstanceType<typeof VdCard> | null>(null)
  const screen = await render({
    components: { VdCard },
    setup: () => ({ card }),
    template: '<button>Før</button><VdCard ref="card">Klar til henting</VdCard>',
  })
  screen.getByRole('button').element().focus()
  card.value!.focus()
  await expect.element(screen.getByRole('button')).toHaveFocus()
  expect(screen.container.querySelector('[tabindex]')).toBeNull()
  const calls = takeConsoleCalls()
  expect(calls).toHaveLength(1)
  expect(calls[0]).toContain('[Vue warn]: VdCard: `focus()` was called on a card with no `heading`')
})

const examples = import.meta.glob('./examples/*.vue', { eager: true, import: 'default' })

test('the example whose action removes its own button moves focus to the heading of the card', async () => {
  const screen = await render(examples['./examples/focus-after-an-action.vue'])
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Jeg har hentet telefonen' })).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByRole('heading', { level: 2, name: 'Reparasjon av telefonen' })).toHaveFocus()
  await expect.element(screen.getByRole('button')).not.toBeInTheDocument()
  await expect.element(screen.getByText('Du hentet telefonen i dag.')).toBeVisible()
})

testExamplesHaveNoAxeViolations(examples)
