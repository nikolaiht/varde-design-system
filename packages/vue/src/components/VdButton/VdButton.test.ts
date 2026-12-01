import { expect, onTestFinished, test, vi } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { ref } from 'vue'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import { tokenColour } from '../../../test/tokens'
import VdCard from '../VdCard/VdCard.vue'
import VdButton from './VdButton.vue'

test('is a button with its text as the name, type button by default', async () => {
  const screen = await render(VdButton, { slots: { default: 'Betal nå' } })
  const b = screen.getByRole('button', { name: 'Betal nå' })
  await expect.element(b).toHaveAttribute('type', 'button')
})

test('emits click on Enter and on Space', async () => {
  const onClick = vi.fn()
  const screen = await render(VdButton, { props: { onClick }, slots: { default: 'Lagre' } })
  screen.getByRole('button').element().focus()
  await userEvent.keyboard('{Enter}')
  await userEvent.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(2)
})

test('disabled stays focusable and does not emit', async () => {
  const onClick = vi.fn()
  const screen = await render(VdButton, { props: { disabled: true, onClick }, slots: { default: 'Lagre' } })
  const b = screen.getByRole('button')
  await expect.element(b).toHaveAttribute('aria-disabled', 'true')
  await expect.element(b).not.toHaveAttribute('disabled')
  await userEvent.tab()
  await expect.element(b).toHaveFocus()
  await b.click({ force: true })
  expect(onClick).not.toHaveBeenCalled()
})

test('a disabled submit button does not submit its form', async () => {
  const onSubmit = vi.fn((event: Event) => event.preventDefault())
  const screen = await render({
    components: { VdButton },
    setup: () => ({ onSubmit }),
    template: '<form @submit="onSubmit"><VdButton type="submit" disabled>Send</VdButton></form>',
  })
  await screen.getByRole('button').click({ force: true })
  expect(onSubmit).not.toHaveBeenCalled()
})

test('loading sets aria-busy, puts its label in the status region and blocks clicks', async () => {
  const onClick = vi.fn()
  const screen = await render(VdButton, { props: { loading: true, loadingLabel: 'Betaler', onClick }, slots: { default: 'Betal nå' } })
  await expect.element(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true')
  await expect.element(screen.getByRole('status')).toHaveTextContent('Betaler')
  await screen.getByRole('button').click({ force: true })
  expect(onClick).not.toHaveBeenCalled()
})

test('the status region is beside the button, not inside it, and the label is also in the button name', async () => {
  const screen = await render(VdButton, { props: { loading: true, loadingLabel: 'Betaler' }, slots: { default: 'Betal nå' } })
  const b = screen.getByRole('button', { name: 'Betal nå Betaler' }).element()
  const status = screen.getByRole('status').element()
  expect(b.contains(status)).toBe(false)
  expect(b.nextElementSibling).toBe(status)
})

test('the status region is there and empty before loading, and is filled when loading starts', async () => {
  const screen = await render(VdButton, { props: { loading: false, loadingLabel: 'Betaler' }, slots: { default: 'Betal nå' } })
  const status = screen.getByRole('status')
  await expect.element(status).toHaveTextContent('')
  await expect.element(screen.getByRole('button')).not.toHaveAttribute('aria-busy')
  await screen.rerender({ loading: true })
  await expect.element(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true')
  await expect.element(status).toHaveTextContent('Betaler')
})

test('a disabled click does not reach what the button sits in', async () => {
  const onParentClick = vi.fn()
  const screen = await render({
    components: { VdButton },
    setup: () => ({ onParentClick }),
    template: '<div @click="onParentClick"><VdButton disabled>Lagre</VdButton></div>',
  })
  await screen.getByRole('button').click({ force: true })
  expect(onParentClick).not.toHaveBeenCalled()
})

test('attributes the caller passes land on the button', async () => {
  const screen = await render(VdButton, { attrs: { id: 'betal' }, slots: { default: 'Betal nå' } })
  await expect.element(screen.getByRole('button')).toHaveAttribute('id', 'betal')
  expect(screen.getByRole('status').element().id).toBe('')
})

test('in forced colours a disabled or loading button takes the system colour for unavailable', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  const screen = await render({
    components: { VdButton },
    template: `
      <VdButton>Aktiv</VdButton>
      <VdButton variant="primary" disabled>Utilgjengelig</VdButton>
      <VdButton variant="primary" loading>Lagrer</VdButton>
      <span style="color: GrayText">Systemfarge</span>
    `,
  })
  const colours = (name: string) => {
    const style = getComputedStyle(screen.getByRole('button', { name }).element())
    return [style.color, style.borderTopColor]
  }
  const grayText = getComputedStyle(screen.getByText('Systemfarge').element()).color
  expect(colours('Utilgjengelig')).toEqual([grayText, grayText])
  expect(colours('Lagrer Laster')).toEqual([grayText, grayText])
  expect(colours('Aktiv')).not.toContain(grayText)
  const borderStyle = (name: string) => getComputedStyle(screen.getByRole('button', { name }).element()).borderTopStyle
  expect(borderStyle('Utilgjengelig')).toBe('dashed')
  expect(borderStyle('Lagrer Laster')).toBe('solid')
  expect(borderStyle('Aktiv')).toBe('solid')
})

test('a disabled button has a dashed border that is drawn, in every variant', async () => {
  const screen = await render({
    components: { VdButton },
    template: `
      <VdButton variant="primary" disabled>primary</VdButton>
      <VdButton variant="secondary" disabled>secondary</VdButton>
      <VdButton variant="ghost" disabled>ghost</VdButton>
      <VdButton variant="danger" disabled>danger</VdButton>
      <VdButton variant="ghost">aktiv</VdButton>
    `,
  })
  const border = (name: string) => {
    const style = getComputedStyle(screen.getByRole('button', { name }).element())
    return [style.borderTopStyle, style.borderTopColor]
  }
  for (const variant of ['primary', 'secondary', 'ghost', 'danger']) {
    expect(border(variant)).toEqual(['dashed', tokenColour('color-border-strong')])
  }
  expect(border('aktiv')[0]).toBe('solid')
})

test('with href it is a link', async () => {
  const screen = await render(VdButton, { props: { href: '/faktura' }, slots: { default: 'Se faktura' } })
  await expect.element(screen.getByRole('link', { name: 'Se faktura' })).toHaveAttribute('href', '/faktura')
})

test('a disabled link has no href', async () => {
  const screen = await render(VdButton, { props: { href: '/faktura', disabled: true }, slots: { default: 'Se faktura' } })
  await expect.element(screen.getByRole('link')).not.toHaveAttribute('href')
})

test('a disabled link is still reached with Tab', async () => {
  const screen = await render(VdButton, { props: { href: '/faktura', disabled: true }, slots: { default: 'Se faktura' } })
  await userEvent.tab()
  await expect.element(screen.getByRole('link')).toHaveFocus()
})

test('shows a focus ring on keyboard focus', async () => {
  const screen = await render(VdButton, { slots: { default: 'Lagre' } })
  await userEvent.tab()
  expect(getComputedStyle(screen.getByRole('button').element()).outlineStyle).toBe('solid')
})

test('is at least 44 CSS pixels tall', async () => {
  const screen = await render(VdButton, { slots: { default: 'Ok' } })
  expect(screen.getByRole('button').element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
})

test('a word longer than the room there is breaks, so the button stays inside what it sits in', async () => {
  const screen = await render({
    components: { VdButton },
    template: `
      <div data-testid="narrow" style="inline-size: 200px">
        <VdButton>Send abonnementsendringsbekreftelse</VdButton>
        <VdButton loading>Henter abonnementsendringsbekreftelsen</VdButton>
        <VdButton href="/bekreftelse">Se abonnementsendringsbekreftelsen</VdButton>
      </div>
    `,
  })
  const edge = screen.getByTestId('narrow').element().getBoundingClientRect().right
  const buttons = [...screen.getByRole('button').elements(), ...screen.getByRole('link').elements()]
  expect(buttons).toHaveLength(3)
  for (const button of buttons) {
    expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(edge)
    expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth)
  }
})

test('a short label is not broken when buttons share a row that is too narrow for them', async () => {
  const screen = await render({
    components: { VdButton },
    template: `
      <div style="display: flex; inline-size: 120px">
        <VdButton>Avbryt</VdButton>
        <VdButton variant="primary">Bestill</VdButton>
        <VdButton loading>Lagre</VdButton>
      </div>
      <VdButton data-testid="alone">Avbryt</VdButton>
    `,
  })
  // Each keeps the height of a button with one line of text: the row is what gives way.
  const oneLine = screen.getByTestId('alone').element().getBoundingClientRect().height
  const buttons = screen.getByRole('button').elements().filter((button) => !button.hasAttribute('data-testid'))
  expect(buttons).toHaveLength(3)
  for (const button of buttons) expect(button.getBoundingClientRect().height).toBe(oneLine)
})

test('there is one root element, which holds the button and the status region and is the button\'s box', async () => {
  const screen = await render(VdButton, { slots: { default: 'Betal nå' } })
  expect(screen.container.children).toHaveLength(1)
  const root = screen.container.firstElementChild!
  const b = screen.getByRole('button').element()
  expect(b.parentElement).toBe(root)
  expect(screen.getByRole('status').element().parentElement).toBe(root)
  expect(getComputedStyle(root).display).toBe('inline-flex')
  expect(getComputedStyle(root).margin).toBe('0px')
  // The root is no larger than the button: the status region inside it takes no room.
  expect(root.getBoundingClientRect().toJSON()).toEqual(b.getBoundingClientRect().toJSON())
})

test('a class and a style from the caller go to the root, and every other attribute and listener to the button', async () => {
  const onFocus = vi.fn()
  const screen = await render({
    components: { VdButton },
    setup: () => ({ onFocus }),
    template: '<VdButton id="betal" class="til-hoyre" style="margin-inline-start: auto" aria-describedby="hjelp" data-testid="knapp" @focus="onFocus">Betal nå</VdButton>',
  })
  const root = screen.container.firstElementChild as HTMLElement
  const b = screen.getByRole('button').element() as HTMLElement
  expect(root.classList.contains('til-hoyre')).toBe(true)
  expect(root.style.marginInlineStart).toBe('auto')
  expect([root.id, root.getAttribute('aria-describedby'), root.getAttribute('data-testid')]).toEqual(['', null, null])
  expect(b.classList.contains('til-hoyre')).toBe(false)
  expect(b.getAttribute('style')).toBeNull()
  expect([b.id, b.getAttribute('aria-describedby'), b.getAttribute('data-testid')]).toEqual(['betal', 'hjelp', 'knapp'])
  b.focus()
  expect(onFocus).toHaveBeenCalledOnce()
})

test('v-show hides and shows the button', async () => {
  const shown = ref(false)
  const screen = await render({
    components: { VdButton },
    setup: () => ({ shown }),
    template: '<VdButton v-show="shown">Betal nå</VdButton>',
  })
  // A Vue warning would fail the test: v-show needs one root element to hide.
  const b = screen.getByText('Betal nå')
  await expect.element(b).not.toBeVisible()
  shown.value = true
  await expect.element(b).toBeVisible()
})

test('a template ref has the root as its element, with the button inside, and focus() puts focus on the button', async () => {
  const button = ref<InstanceType<typeof VdButton> | null>(null)
  const link = ref<InstanceType<typeof VdButton> | null>(null)
  const screen = await render({
    components: { VdButton },
    setup: () => ({ button, link }),
    template: '<VdButton ref="button">Betal nå</VdButton><VdButton ref="link" href="/faktura">Se faktura</VdButton>',
  })
  const b = screen.getByRole('button').element()
  expect(button.value!.$el).toBeInstanceOf(HTMLElement)
  expect((button.value!.$el as HTMLElement).contains(b)).toBe(true)
  button.value!.focus()
  await expect.element(screen.getByRole('button')).toHaveFocus()
  link.value!.focus()
  await expect.element(screen.getByRole('link')).toHaveFocus()
})

test('stretched by a column it sits in, the button fills its root', async () => {
  const screen = await render({
    components: { VdButton },
    template: '<div data-testid="column" style="display: flex; flex-direction: column; inline-size: 300px"><VdButton>Betal nå</VdButton></div>',
  })
  expect(screen.getByRole('button').element().getBoundingClientRect().width).toBe(300)
})

test('the label is not hyphenated, also inside a component that hyphenates its content', async () => {
  const screen = await render({
    components: { VdButton, VdCard },
    template: '<VdButton>Avbryt</VdButton><VdCard><p>Tekst</p><template #footer><VdButton>Bestill</VdButton></template></VdCard>',
  })
  expect(getComputedStyle(screen.getByText('Tekst').element()).hyphens).toBe('auto')
  for (const name of ['Avbryt', 'Bestill'])
    expect(getComputedStyle(screen.getByText(name).element()).hyphens, name).toBe('manual')
})

testExamplesHaveNoAxeViolations(import.meta.glob('./examples/*.vue', { eager: true, import: 'default' }))
