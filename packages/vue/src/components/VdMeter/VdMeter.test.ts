import { expect, onTestFinished, test } from 'vitest'
import { cdp } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import { tokenColour } from '../../../test/tokens'
import VdMeter from './VdMeter.vue'
import type { VdMeterProps } from './VdMeter.vue'

test('is a meter with label, range and value text', async () => {
  const screen = await render(VdMeter, { props: { label: 'Databruk', value: 7.2, max: 10, valueText: '7,2 av 10 GB brukt' } })
  const meter = screen.getByRole('meter', { name: 'Databruk' })
  await expect.element(meter).toHaveAttribute('aria-valuenow', '7.2')
  await expect.element(meter).toHaveAttribute('aria-valuemin', '0')
  await expect.element(meter).toHaveAttribute('aria-valuemax', '10')
  await expect.element(meter).toHaveAttribute('aria-valuetext', '7,2 av 10 GB brukt')
  await expect.element(screen.getByText('7,2 av 10 GB brukt')).toBeVisible()
})

test('a value above max fills the bar and no more', async () => {
  const screen = await render(VdMeter, { props: { label: 'Databruk', value: 14, max: 10, valueText: '14 av 10 GB brukt' } })
  await expect.element(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '10')
  const track = screen.container.querySelector('.vd-meter__track')!.getBoundingClientRect()
  const fill = screen.container.querySelector('.vd-meter__fill')!.getBoundingClientRect()
  expect(fill.width).toBeCloseTo(track.width, 0)
})

test('an unknown value is not a meter: the label and the value text are plain text and the bar is empty and hidden', async () => {
  const screen = await render(VdMeter, { props: { label: 'Databruk', value: NaN, max: 10, valueText: 'Ukjent forbruk' } })
  expect(screen.container.querySelector('[role="meter"]')).toBeNull()
  expect(screen.container.querySelector('[aria-valuenow], [aria-valuemin], [aria-valuemax], [aria-valuetext], [aria-labelledby]')).toBeNull()
  await expect.element(screen.getByText('Databruk')).toBeVisible()
  await expect.element(screen.getByText('Ukjent forbruk')).toBeVisible()
  expect(screen.container.querySelector('.vd-meter__bar')!.getAttribute('aria-hidden')).toBe('true')
  expect(screen.container.querySelector('.vd-meter__fill')!.getBoundingClientRect().width).toBe(0)
  expect(screen.container.querySelector('.vd-meter__value .vd-icon')).toBeNull()
})

// `undefined` is how a caller says the value is not known yet, while the usage loads for one. The
// prop is still required: this test would fail on the warning Vue gives for a prop of the wrong type.
test('a value of `undefined` is unknown too: no role, no range and no value, and it becomes a meter when the value comes', async () => {
  const props: VdMeterProps = { label: 'Databruk', value: undefined, max: 10, valueText: 'Henter forbruk', thresholds: { warning: 0 } }
  const screen = await render(VdMeter, { props })
  expect(screen.container.querySelector('[role="meter"]')).toBeNull()
  expect(screen.container.querySelector('[aria-valuenow], [aria-valuemin], [aria-valuemax], [aria-valuetext], [aria-labelledby]')).toBeNull()
  await expect.element(screen.getByText('Databruk')).toBeVisible()
  await expect.element(screen.getByText('Henter forbruk')).toBeVisible()
  expect(screen.container.querySelector('.vd-meter__bar')!.getAttribute('aria-hidden')).toBe('true')
  expect(screen.container.querySelector('.vd-meter__fill')!.getBoundingClientRect().width).toBe(0)
  expect(screen.container.querySelector('.vd-meter__value .vd-icon')).toBeNull()

  await screen.rerender({ value: 3.2, valueText: '3,2 av 10 GB brukt' })
  await expect.element(screen.getByRole('meter', { name: 'Databruk' })).toHaveAttribute('aria-valuenow', '3.2')
})

test('the fill is as wide as the share of the range that is used', async () => {
  const screen = await render(VdMeter, { props: { label: 'Databruk', value: 15, min: 10, max: 20, valueText: '15 GB' } })
  await expect.element(screen.getByRole('meter')).toHaveAttribute('aria-valuemin', '10')
  const track = screen.container.querySelector('.vd-meter__track')!.getBoundingClientRect()
  const fill = screen.container.querySelector('.vd-meter__fill')!.getBoundingClientRect()
  expect(fill.width).toBeCloseTo(track.width / 2, 0)
  expect(fill.left).toBeCloseTo(track.left, 0)
})

test('the label and the value text are outside the meter, whose children are not presented', async () => {
  const screen = await render(VdMeter, { props: { label: 'Databruk', value: 7.2, max: 10, valueText: '7,2 av 10 GB brukt' } })
  const meter = screen.getByRole('meter').element()
  expect(meter.textContent).toBe('')
  expect(meter.contains(screen.getByText('Databruk').element())).toBe(false)
  await expect.element(screen.getByText('Databruk')).toBeVisible()
})

test('a range that is turned around is not a meter either', async () => {
  const screen = await render(VdMeter, {
    props: { label: 'Databruk', value: 7, min: 10, max: 5, valueText: 'Ukjent forbruk', thresholds: { warning: 0 } },
  })
  expect(screen.container.querySelector('[role="meter"]')).toBeNull()
  expect(screen.container.querySelector('.vd-meter__fill')!.getBoundingClientRect().width).toBe(0)
})

test('a neutral meter has no tone label, in the page or in its value text', async () => {
  const screen = await render(VdMeter, {
    props: { label: 'Databruk', value: 5, max: 10, valueText: '5 av 10 GB brukt', thresholds: { warning: 0.8, danger: 1 } },
  })
  await expect.element(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', '5 av 10 GB brukt')
  expect(screen.container.querySelector('.vd-meter__value')!.textContent!.trim()).toBe('5 av 10 GB brukt')
})

test.each([
  [8, 'Nærmer seg grensen'],
  [10, 'Grensen er nådd'],
] as const)('at value %s the tone label "%s" is in the page for assistive technology and in the value text', async (value, toneLabel) => {
  const screen = await render(VdMeter, {
    props: { label: 'Databruk', value, max: 10, valueText: `${value} av 10 GB brukt`, thresholds: { warning: 0.8, danger: 1 } },
  })
  await expect.element(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', `${value} av 10 GB brukt. ${toneLabel}`)
  const hidden = screen.container.querySelector('.vd-meter__value .vd-visually-hidden')!
  expect(hidden.textContent).toBe(`${toneLabel}: `)
  expect(hidden.closest('[aria-hidden="true"]')).toBeNull()
  expect(screen.container.querySelector('[aria-live]')).toBeNull()
  await expect.element(screen.getByText(`${value} av 10 GB brukt`)).toBeVisible()
})

test('a tone label that is passed is used, and the other keeps its default', async () => {
  const screen = await render({
    components: { VdMeter },
    template: `
      <VdMeter label="Data" :value="8" :max="10" value-text="8 GB" :thresholds="{ warning: 0.8, danger: 1 }" :tone-labels="{ warning: 'Snart tomt' }" />
      <VdMeter label="Tale" :value="10" :max="10" value-text="10 timer" :thresholds="{ warning: 0.8, danger: 1 }" :tone-labels="{ warning: 'Snart tomt' }" />
    `,
  })
  await expect.element(screen.getByRole('meter', { name: 'Data' })).toHaveAttribute('aria-valuetext', '8 GB. Snart tomt')
  await expect.element(screen.getByRole('meter', { name: 'Tale' })).toHaveAttribute('aria-valuetext', '10 timer. Grensen er nådd')
  expect([...screen.container.querySelectorAll('.vd-meter__value .vd-visually-hidden')].map(el => el.textContent)).toEqual(['Snart tomt: ', 'Grensen er nådd: '])
})

test.each([
  ['neutral', 5, 'color-fill-neutral', 0],
  ['warning', 8, 'color-fill-warning', 1],
  ['danger', 10, 'color-fill-danger', 1],
] as const)('tone %s has its fill colour, and an icon beside the value text unless it is neutral', async (tone, value, token, icons) => {
  const screen = await render(VdMeter, {
    props: { label: 'Databruk', value, max: 10, valueText: `${value} av 10 GB brukt`, thresholds: { warning: 0.8, danger: 1 } },
  })
  expect(getComputedStyle(screen.container.querySelector('.vd-meter__fill')!).fill).toBe(tokenColour(token))
  expect(getComputedStyle(screen.container.querySelector('.vd-meter__track')!).backgroundColor).toBe(tokenColour('color-fill-track'))
  const icon = screen.container.querySelectorAll('.vd-meter__value .vd-icon')
  expect(icon).toHaveLength(icons)
  if (tone !== 'neutral') {
    expect(icon[0]!.getAttribute('aria-hidden')).toBe('true')
    expect(getComputedStyle(icon[0]!).color).toBe(tokenColour(`color-text-${tone}`))
  }
})

test('the warning and the danger icon are not the same drawing', async () => {
  const screen = await render({
    components: { VdMeter },
    template: `
      <VdMeter label="Data" :value="8" :max="10" value-text="8 av 10 GB brukt" :thresholds="{ warning: 0.8, danger: 1 }" />
      <VdMeter label="Tale" :value="10" :max="10" value-text="10 av 10 timer brukt" :thresholds="{ warning: 0.8, danger: 1 }" />
    `,
  })
  const [warning, danger] = [...screen.container.querySelectorAll('.vd-meter__value .vd-icon path')].map(path => path.getAttribute('d'))
  expect(warning).toBeTruthy()
  expect(danger).toBeTruthy()
  expect(warning).not.toBe(danger)
})

test('the root has no outer margin', async () => {
  const screen = await render(VdMeter, { props: { label: 'Databruk', value: 5, max: 10, valueText: '5 av 10 GB brukt' } })
  expect(getComputedStyle(screen.container.firstElementChild!).margin).toBe('0px')
})

test('in forced colours the bar has a border, and the fill and the tone icon are drawn in the text colour on the ground', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  const screen = await render({
    components: { VdMeter },
    template: `
      <VdMeter label="Databruk" :value="8" :max="10" value-text="8 av 10 GB brukt" :thresholds="{ warning: 0.8 }" />
      <VdMeter label="Tale" :value="10" :max="10" value-text="10 av 10 timer brukt" :thresholds="{ danger: 1 }" />
      <span style="color: CanvasText; background-color: Canvas">Systemfarge</span>
    `,
  })
  const system = getComputedStyle(screen.getByText('Systemfarge').element())
  const bar = getComputedStyle(screen.getByRole('meter', { name: 'Databruk' }).element())
  expect([bar.borderTopStyle, bar.borderTopWidth]).toEqual(['solid', '1px'])
  const fill = screen.container.querySelector('.vd-meter__fill')!
  expect(getComputedStyle(fill).fill).toBe(system.color)
  expect(getComputedStyle(screen.container.querySelector('.vd-meter__track')!).backgroundColor).toBe(system.backgroundColor)
  expect(system.color).not.toBe(system.backgroundColor)
  expect(fill.getBoundingClientRect().width).toBeGreaterThan(0)
  // The icon's colour is set on the drawing itself, which the browser does not replace, so the
  // component gives it the system's text colour: the warning icon and the danger icon alike.
  const icons = [...screen.container.querySelectorAll('.vd-meter__value .vd-icon')]
  expect(icons).toHaveLength(2)
  for (const icon of icons) {
    expect(icon.getBoundingClientRect().width).toBeGreaterThan(0)
    expect(getComputedStyle(icon).color).toBe(system.color)
  }
})

test('a word longer than the room there is breaks, and nothing sticks out of what it sits in', async () => {
  const screen = await render({
    components: { VdMeter },
    template: `
      <div data-testid="narrow" style="inline-size: 160px">
        <VdMeter label="Sendte abonnementsendringsbekreftelser" :value="8" :max="10" value-text="8 av 10 abonnementsendringsbekreftelser" :thresholds="{ warning: 0.5 }" />
      </div>
    `,
  })
  const narrow = screen.getByTestId('narrow').element()
  expect(narrow.scrollWidth).toBeLessThanOrEqual(narrow.clientWidth)
})

test('the label and the value text are hyphenated before a word is broken', async () => {
  const screen = await render(VdMeter, { props: { label: 'Databruk', value: 5, max: 10, valueText: '5 av 10 GB brukt' } })
  for (const text of ['Databruk', '5 av 10 GB brukt'])
    expect(getComputedStyle(screen.getByText(text).element()).hyphens, text).toBe('auto')
})

testExamplesHaveNoAxeViolations(import.meta.glob('./examples/*.vue', { eager: true, import: 'default' }))
