import { expect, onTestFinished, test, vi } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { ref } from 'vue'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import VdSwitch from './VdSwitch.vue'

/** Where the thumb sits and how the track is drawn, the two things that carry state without colour. */
function shape(input: Element): { thumbStart: number; thumbSize: number; trackBorder: string } {
  const thumb = getComputedStyle(input, '::before')
  return {
    thumbStart: Number.parseFloat(thumb.marginInlineStart),
    thumbSize: Number.parseFloat(thumb.borderTopWidth) * 2,
    trackBorder: getComputedStyle(input).borderTopStyle,
  }
}

test('is a switch named by its label, off by default', async () => {
  const screen = await render(VdSwitch, { props: { label: 'Bruk i utlandet' } })
  await expect.element(screen.getByRole('switch', { name: 'Bruk i utlandet' })).not.toBeChecked()
})

test('Space and a click on the label both toggle it', async () => {
  const onUpdate = vi.fn()
  const screen = await render(VdSwitch, { props: { label: 'Bruk i utlandet', modelValue: false, 'onUpdate:modelValue': onUpdate } })
  screen.getByRole('switch').element().focus()
  await userEvent.keyboard(' ')
  expect(onUpdate).toHaveBeenLastCalledWith(true)
  await screen.getByText('Bruk i utlandet').click()
  expect(onUpdate).toHaveBeenCalledTimes(2)
})

test('follows the model', async () => {
  const screen = await render(VdSwitch, { props: { label: 'Bruk i utlandet', modelValue: true } })
  await expect.element(screen.getByRole('switch')).toBeChecked()
  await screen.rerender({ modelValue: false })
  await expect.element(screen.getByRole('switch')).not.toBeChecked()
})

test('the description is announced', async () => {
  const screen = await render(VdSwitch, { props: { label: 'Skjult nummer', description: '29 kr i måneden' } })
  await expect.element(screen.getByRole('switch')).toHaveAccessibleDescription('29 kr i måneden')
})

test('disabled stays focusable and does not change', async () => {
  const onUpdate = vi.fn()
  const screen = await render(VdSwitch, { props: { label: 'Skjult nummer', disabled: true, 'onUpdate:modelValue': onUpdate } })
  await expect.element(screen.getByRole('switch')).toHaveAttribute('aria-disabled', 'true')
  await expect.element(screen.getByRole('switch')).not.toHaveAttribute('disabled')
  await userEvent.tab(); await expect.element(screen.getByRole('switch')).toHaveFocus()
  await userEvent.keyboard(' '); expect(onUpdate).not.toHaveBeenCalled()
  await expect.element(screen.getByRole('switch')).not.toBeChecked()
})

test('a click on the label of a disabled switch does not change it', async () => {
  const onUpdate = vi.fn()
  const screen = await render(VdSwitch, { props: { label: 'Skjult nummer', disabled: true, modelValue: true, 'onUpdate:modelValue': onUpdate } })
  // Forced, because Playwright waits for the control a label belongs to not to be aria-disabled.
  await screen.getByText('Skjult nummer').click({ force: true })
  expect(onUpdate).not.toHaveBeenCalled()
  await expect.element(screen.getByRole('switch')).toBeChecked()
})

test('a disabled click does not reach what the switch sits in, from the switch or from its label', async () => {
  const onParentClick = vi.fn()
  const screen = await render({
    components: { VdSwitch },
    setup: () => ({ onParentClick }),
    template: '<div @click="onParentClick"><VdSwitch label="Skjult nummer" disabled /></div>',
  })
  await screen.getByRole('switch').click({ force: true })
  await screen.getByText('Skjult nummer').click({ force: true })
  expect(onParentClick).not.toHaveBeenCalled()
})

test('a click listener from the caller runs when the switch is used, and not when it is disabled', async () => {
  const onClick = vi.fn()
  const screen = await render(VdSwitch, { props: { label: 'Skjult nummer', disabled: false, onClick } })
  await screen.getByRole('switch').click()
  expect(onClick).toHaveBeenCalledOnce()
  expect(onClick.mock.calls[0]![0]).toBeInstanceOf(MouseEvent)
  await screen.rerender({ disabled: true })
  await screen.getByRole('switch').click({ force: true })
  await screen.getByText('Skjult nummer').click({ force: true })
  expect(onClick).toHaveBeenCalledOnce()
})

test('the name is on the input', async () => {
  const screen = await render(VdSwitch, { props: { label: 'Skjult nummer', name: 'skjult' } })
  await expect.element(screen.getByRole('switch')).toHaveAttribute('name', 'skjult')
})

test('an id and an aria-describedby from the caller are kept, the caller ids first', async () => {
  const screen = await render({
    components: { VdSwitch },
    template: `
      <VdSwitch id="utland" aria-describedby="vilkar" label="Bruk i utlandet" description="Gjelder i EU og EØS." />
      <p id="vilkar">Egne priser utenfor EU.</p>
    `,
  })
  const input = screen.getByRole('switch').element()
  expect(input.id).toBe('utland')
  expect(screen.getByText('Bruk i utlandet').element().getAttribute('for')).toBe('utland')
  await expect.element(screen.getByRole('switch')).toHaveAccessibleDescription('Egne priser utenfor EU. Gjelder i EU og EØS.')
})

test('on and off are told by where the thumb is, and disabled by a dashed track', async () => {
  const screen = await render({
    components: { VdSwitch },
    template: `
      <VdSwitch label="Av" />
      <VdSwitch label="På" :model-value="true" />
      <VdSwitch label="Utilgjengelig" :model-value="true" disabled />
    `,
  })
  const off = shape(screen.getByRole('switch', { name: 'Av' }).element())
  const on = shape(screen.getByRole('switch', { name: 'På' }).element())
  const disabled = shape(screen.getByRole('switch', { name: 'Utilgjengelig' }).element())
  expect(on.thumbStart).toBeGreaterThan(off.thumbStart + off.thumbSize)
  expect(disabled.thumbStart).toBe(on.thumbStart)
  expect([off.trackBorder, on.trackBorder, disabled.trackBorder]).toEqual(['solid', 'solid', 'dashed'])
})

test('in forced colours the thumb and the dashed track are still there, in the system colour for unavailable when disabled', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  const screen = await render({
    components: { VdSwitch },
    template: `
      <VdSwitch label="Av" />
      <VdSwitch label="På" :model-value="true" />
      <VdSwitch label="Utilgjengelig" disabled />
      <span style="color: GrayText">Systemfarge</span>
    `,
  })
  const input = (name: string) => screen.getByRole('switch', { name }).element()
  const off = shape(input('Av'))
  const on = shape(input('På'))
  const disabled = shape(input('Utilgjengelig'))
  expect(off.thumbSize).toBeGreaterThan(0)
  expect(on.thumbStart).toBeGreaterThan(off.thumbStart + off.thumbSize)
  expect([off.trackBorder, on.trackBorder, disabled.trackBorder]).toEqual(['solid', 'solid', 'dashed'])

  const grayText = getComputedStyle(screen.getByText('Systemfarge').element()).color
  const colours = (name: string) => [
    getComputedStyle(input(name)).borderTopColor,
    getComputedStyle(input(name), '::before').borderTopColor,
    getComputedStyle(screen.getByText(name).element()).color,
  ]
  expect(colours('Utilgjengelig')).toEqual([grayText, grayText, grayText])
  expect(colours('Av')).not.toContain(grayText)
  // The thumb is drawn in a colour other than the track's ground, on as well as off.
  for (const name of ['Av', 'På']) {
    expect(getComputedStyle(input(name), '::before').borderTopColor).not.toBe(getComputedStyle(input(name)).backgroundColor)
  }
})

test('the thumb moves over the fast duration, and not at all with reduced motion', async () => {
  const screen = await render(VdSwitch, { props: { label: 'Bruk i utlandet' } })
  const thumb = () => getComputedStyle(screen.getByRole('switch').element(), '::before')
  const fast = getComputedStyle(document.documentElement).getPropertyValue('--vd-duration-fast').trim()
  expect(fast).toBe('120ms')
  expect(thumb().transitionDuration).toBe('0.12s')
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(thumb().transitionDuration).toBe('0s')
})

test('shows a focus ring on keyboard focus', async () => {
  const screen = await render(VdSwitch, { props: { label: 'Bruk i utlandet' } })
  await userEvent.tab()
  expect(getComputedStyle(screen.getByRole('switch').element()).outlineStyle).toBe('solid')
})

test('is at least 24 by 24 CSS pixels', async () => {
  const screen = await render(VdSwitch, { props: { label: 'Bruk i utlandet' } })
  const box = screen.getByRole('switch').element().getBoundingClientRect()
  expect(box.width).toBeGreaterThanOrEqual(24)
  expect(box.height).toBeGreaterThanOrEqual(24)
})

test('the root has no outer margin', async () => {
  const screen = await render(VdSwitch, { props: { label: 'Bruk i utlandet', description: 'Gjelder i EU og EØS.' } })
  expect(getComputedStyle(screen.container.firstElementChild!).margin).toBe('0px')
})

test('a word longer than the room there is breaks, and nothing sticks out of what it sits in', async () => {
  const screen = await render({
    components: { VdSwitch },
    template: `
      <div data-testid="narrow" style="inline-size: 160px">
        <VdSwitch label="Send abonnementsendringsbekreftelse" description="Sendes som abonnementsendringsbekreftelse." />
      </div>
    `,
  })
  const narrow = screen.getByTestId('narrow').element()
  expect(narrow.scrollWidth).toBeLessThanOrEqual(narrow.clientWidth)
})

test('a class and a style from the caller go to the root, and every other attribute to the input', async () => {
  const screen = await render({
    components: { VdSwitch },
    template: '<VdSwitch label="Bruk i utlandet" class="til-hoyre" style="margin-inline-start: auto" data-testid="bryter" />',
  })
  const root = screen.container.firstElementChild as HTMLElement
  const input = screen.getByRole('switch').element() as HTMLElement
  expect(root.classList.contains('vd-switch')).toBe(true)
  expect(root.classList.contains('til-hoyre')).toBe(true)
  expect(root.style.marginInlineStart).toBe('auto')
  expect(root.getAttribute('data-testid')).toBeNull()
  expect(input.classList.contains('til-hoyre')).toBe(false)
  expect(input.getAttribute('style')).toBeNull()
  expect(input.getAttribute('data-testid')).toBe('bryter')
})

test('focus() puts focus on the switch', async () => {
  const toggle = ref<InstanceType<typeof VdSwitch> | null>(null)
  const screen = await render({
    components: { VdSwitch },
    setup: () => ({ toggle }),
    template: '<VdSwitch ref="toggle" label="Bruk i utlandet" />',
  })
  toggle.value!.focus()
  await expect.element(screen.getByRole('switch')).toHaveFocus()
})

test('the label and the description are hyphenated before a word is broken', async () => {
  const screen = await render(VdSwitch, { props: { label: 'Skjult nummer', description: '29 kr i måneden' } })
  for (const text of ['Skjult nummer', '29 kr i måneden'])
    expect(getComputedStyle(screen.getByText(text).element()).hyphens, text).toBe('auto')
})

testExamplesHaveNoAxeViolations(import.meta.glob('./examples/*.vue', { eager: true, import: 'default' }))
