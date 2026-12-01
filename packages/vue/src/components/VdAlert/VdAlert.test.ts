import { expect, onTestFinished, test } from 'vitest'
import { cdp } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import { tokenColour } from '../../../test/tokens'
import VdStack from '../VdStack/VdStack.vue'
import VdAlert from './VdAlert.vue'

test('by default it has no live-region role', async () => {
  const screen = await render(VdAlert, { slots: { default: 'Fakturaen er betalt.' } })
  expect(screen.container.querySelector('[role]')).toBeNull()
  await expect.element(screen.getByText('Fakturaen er betalt.')).toBeVisible()
})

test.each([['polite', 'status'], ['assertive', 'alert']] as const)('announce %s is role %s', async (announce, role) => {
  const screen = await render(VdAlert, { props: { announce }, slots: { default: 'Lagret.' } })
  // The whole text of the live region: the tone label is inside it, so it is read out with the message.
  await expect.element(screen.getByRole(role)).toHaveTextContent('Informasjon: Lagret.')
})

test.each([['info', 'Informasjon'], ['success', 'Vellykket'], ['warning', 'Advarsel'], ['danger', 'Feil']] as const)(
  'tone %s is said in text',
  async (tone, label) => {
    const screen = await render(VdAlert, { props: { tone }, slots: { default: 'Melding' } })
    expect(screen.container.textContent).toContain(`${label}:`)
    expect(screen.container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  },
)

test('the tone label can be replaced, and comes before the title', async () => {
  const screen = await render(VdAlert, {
    props: { tone: 'danger', toneLabel: 'Error', title: 'Payment failed' },
    slots: { default: 'Try again.' },
  })
  expect(screen.container.textContent).toBe('Error: Payment failedTry again.')
})

test('title and actions render', async () => {
  const screen = await render(VdAlert, {
    props: { tone: 'warning', title: 'Faktura forfalt' },
    slots: { default: 'Betal innen 3 dager.', actions: '<button>Betal nå</button>' },
  })
  await expect.element(screen.getByText('Faktura forfalt')).toBeVisible()
  await expect.element(screen.getByRole('button', { name: 'Betal nå' })).toBeVisible()
  expect(screen.container.querySelector('h1,h2,h3,h4,h5,h6')).toBeNull()
  expect(getComputedStyle(screen.getByText('Faktura forfalt').element()).fontWeight).toBe('700')
})

test.each(['info', 'success', 'warning', 'danger'] as const)('tone %s has its subtle surface and its border', async (tone) => {
  const screen = await render(VdAlert, { props: { tone }, slots: { default: 'Melding' } })
  const style = getComputedStyle(screen.container.querySelector('.vd-alert__box')!)
  expect(style.backgroundColor).toBe(tokenColour(`color-surface-${tone}-subtle`))
  expect(style.borderTopColor).toBe(tokenColour(`color-border-${tone}`))
})

test('the root has no outer margin', async () => {
  const screen = await render(VdAlert, { props: { title: 'Tittel' }, slots: { default: 'Melding' } })
  expect(getComputedStyle(screen.container.firstElementChild!).margin).toBe('0px')
})

test('in forced colours the alert still has a border around it and its icon', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  const screen = await render(VdAlert, { props: { tone: 'warning' }, slots: { default: 'Melding' } })
  const style = getComputedStyle(screen.container.querySelector('.vd-alert__box')!)
  expect([style.borderTopStyle, style.borderTopWidth]).toEqual(['solid', '1px'])
  expect(screen.container.querySelector('svg')!.getBoundingClientRect().width).toBeGreaterThan(0)
})

test.each([['polite', 'status'], ['assertive', 'alert']] as const)(
  'a closed %s alert has its role element in the page, empty, and opening it puts the content into that same element',
  async (announce, role) => {
    const screen = await render(VdAlert, {
      props: { tone: 'success', announce, open: false, title: 'Lagret' },
      slots: { default: 'Endringene er lagret.' },
    })
    const region = screen.getByRole(role).element()
    expect(region).toBe(screen.container.firstElementChild)
    expect(region.textContent).toBe('')
    expect(region.childElementCount).toBe(0)
    await screen.rerender({ open: true })
    await expect.element(screen.getByRole(role)).toHaveTextContent('Vellykket: LagretEndringene er lagret.')
    expect(screen.getByRole(role).element()).toBe(region)
    await screen.rerender({ open: false })
    expect(region.isConnected).toBe(true)
    expect(region.textContent).toBe('')
  },
)

test('a closed alert that is not announced renders nothing visible', async () => {
  const screen = await render(VdAlert, { props: { open: false, title: 'Tittel' }, slots: { default: 'Melding', actions: '<button>Lukk</button>' } })
  const root = screen.container.firstElementChild!
  expect(root.hasAttribute('role')).toBe(false)
  expect(root.textContent).toBe('')
  expect(root.querySelector('svg')).toBeNull()
  expect(root.getBoundingClientRect().height).toBe(0)
})

test('a closed alert between two items in a stack adds no height and no gap, and stays in the page', async () => {
  const screen = await render({
    components: { VdAlert, VdStack },
    template: `
      <VdStack data-testid="without"><p>En</p><p>To</p></VdStack>
      <VdStack data-testid="with"><p>En</p><VdAlert announce="polite" :open="false">Lagret.</VdAlert><p>To</p></VdStack>
    `,
  })
  const height = (id: string) => screen.getByTestId(id).element().getBoundingClientRect().height
  expect(height('with')).toBe(height('without'))
  const region = screen.getByRole('status').element()
  expect(region.isConnected).toBe(true)
  // Out of flow, not removed: `display: none` would take the live region out of the accessibility tree.
  expect(getComputedStyle(region).position).toBe('absolute')
  expect(getComputedStyle(region).display).toBe('block')
})

test('a title on its own is an alert', async () => {
  const screen = await render(VdAlert, { props: { tone: 'danger', title: 'Betalingen ble ikke gjennomført' } })
  expect(screen.container.textContent).toBe('Feil: Betalingen ble ikke gjennomført')
  await expect.element(screen.getByText('Betalingen ble ikke gjennomført')).toBeVisible()
  expect(screen.container.querySelector('.vd-alert__message')).toBeNull()
})

test('open decides what is shown, whatever the slot holds', async () => {
  const screen = await render({
    components: { VdAlert },
    data: () => ({ open: false, msg: '' }),
    template: `
      <button @click="msg = 'Lagret.'; open = true">Lagre</button>
      <VdAlert announce="polite" :open="open"><span>{{ msg }}</span></VdAlert>
    `,
  })
  const region = screen.getByRole('status').element()
  expect(region.childElementCount).toBe(0)
  await screen.getByRole('button', { name: 'Lagre' }).click()
  await expect.element(screen.getByRole('status')).toHaveTextContent('Informasjon: Lagret.')
  expect(screen.getByRole('status').element()).toBe(region)
})

test('a word longer than the room there is breaks, and nothing sticks out of what it sits in', async () => {
  const screen = await render({
    components: { VdAlert },
    template: `
      <div data-testid="narrow" style="inline-size: 160px">
        <VdAlert tone="warning" title="Ingen abonnementsendringsbekreftelse">
          Be om en ny abonnementsendringsbekreftelse.
          <template #actions><button type="button">Send</button></template>
        </VdAlert>
      </div>
    `,
  })
  const narrow = screen.getByTestId('narrow').element()
  expect(narrow.scrollWidth).toBeLessThanOrEqual(narrow.clientWidth)
})

test('a word in the title that does not fit is hyphenated by the language of the page', async () => {
  expect(document.documentElement.lang).toBe('nb')
  const screen = await render(VdAlert, { props: { title: 'Ingen abonnementsendringsbekreftelse' } })
  const style = getComputedStyle(screen.getByText('Ingen abonnementsendringsbekreftelse').element())
  expect(style.hyphens).toBe('auto')
  expect(style.overflowWrap).toBe('break-word')
})

test('the message is hyphenated before a word is broken, as the title is', async () => {
  const screen = await render(VdAlert, { props: { title: 'Faktura forfalt' }, slots: { default: 'Betal innen fredag.' } })
  for (const text of ['Faktura forfalt', 'Betal innen fredag.'])
    expect(getComputedStyle(screen.getByText(text).element()).hyphens, text).toBe('auto')
})

testExamplesHaveNoAxeViolations(import.meta.glob('./examples/*.vue', { eager: true, import: 'default' }))
