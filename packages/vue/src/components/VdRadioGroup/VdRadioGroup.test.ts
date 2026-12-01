import { expect, onTestFinished, test, vi } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { ref } from 'vue'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import { tokenColour } from '../../../test/tokens'
import VdTextField from '../VdTextField/VdTextField.vue'
import VdRadioGroup from './VdRadioGroup.vue'

const options = [
  { value: 's', label: 'Varde 5 GB', description: '299 kr i måneden' },
  { value: 'm', label: 'Varde 15 GB', description: '399 kr i måneden' },
  { value: 'l', label: 'Varde Fri', description: '499 kr i måneden', disabled: true },
]

test('is a named radio group', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options } })
  await expect.element(screen.getByRole('radiogroup', { name: /Velg abonnement/ })).toBeInTheDocument()
  expect(screen.getByRole('radio').elements()).toHaveLength(3)
  await expect.element(screen.getByRole('radio', { name: 'Varde 5 GB' })).toHaveAccessibleDescription('299 kr i måneden')
})

test('arrow keys move the selection and update the model, skipping a disabled option', async () => {
  const onUpdate = vi.fn()
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options, modelValue: 's', 'onUpdate:modelValue': onUpdate } })
  screen.getByRole('radio', { name: 'Varde 5 GB' }).element().focus()
  await userEvent.keyboard('{ArrowDown}')
  expect(onUpdate).toHaveBeenLastCalledWith('m')
  await userEvent.keyboard('{ArrowDown}')
  expect(onUpdate).toHaveBeenLastCalledWith('s')
})

test('the group is one tab stop', async () => {
  const screen = await render({
    components: { VdRadioGroup },
    setup: () => ({ options }),
    template: '<VdRadioGroup legend="Velg" :options="options" model-value="m" /><button>Neste</button>',
  })
  await userEvent.tab()
  await expect.element(screen.getByRole('radio', { name: 'Varde 15 GB' })).toHaveFocus()
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Neste' })).toHaveFocus()
})

test('a group error is announced on the group', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options, error: 'Velg et abonnement.' } })
  const group = screen.getByRole('radiogroup')
  await expect.element(group).toHaveAccessibleDescription('Feil: Velg et abonnement.')
  await expect.element(group).toHaveAttribute('aria-invalid', 'true')
})

test('the group description and the error are both announced, description first', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options, description: 'Du kan bytte når som helst.', error: 'Velg et abonnement.' } })
  await expect.element(screen.getByRole('radiogroup')).toHaveAccessibleDescription('Du kan bytte når som helst. Feil: Velg et abonnement.')
})

test('without an error or descriptions nothing is invalid and nothing has an empty description', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg', options: [{ value: 'a', label: 'A' }] } })
  await expect.element(screen.getByRole('radiogroup')).not.toHaveAttribute('aria-invalid')
  await expect.element(screen.getByRole('radiogroup')).not.toHaveAttribute('aria-describedby')
  await expect.element(screen.getByRole('radio')).not.toHaveAttribute('aria-describedby')
})

test('required is said in the legend and to assistive technology on the group, and no radio is natively required', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options, required: true } })
  const group = screen.getByRole('radiogroup', { name: 'Velg abonnement (må velges)' })
  await expect.element(group).toHaveAttribute('aria-required', 'true')
  expect(screen.getByRole('radio').elements().some(el => (el as HTMLInputElement).required)).toBe(false)
  await screen.rerender({ required: false })
  await expect.element(screen.getByRole('radiogroup')).not.toHaveAttribute('aria-required')
})

test('an empty required group does not keep its form from being submitted', async () => {
  const onSubmit = vi.fn((event: Event) => event.preventDefault())
  const screen = await render({
    components: { VdRadioGroup },
    setup: () => ({ options, onSubmit }),
    template: '<form @submit="onSubmit"><VdRadioGroup legend="Velg abonnement" :options="options" required /><button>Send</button></form>',
  })
  await screen.getByRole('button', { name: 'Send' }).click()
  expect(onSubmit).toHaveBeenCalledOnce()
})

// The stance of the system: a field reports what is wrong through its `error` prop, and the form
// sets `novalidate`, which is what turns off the browser's own check of an e-mail address.
test('a novalidate form with an empty required group and a malformed e-mail address is submitted', async () => {
  const onSubmit = vi.fn((event: Event) => event.preventDefault())
  const screen = await render({
    components: { VdRadioGroup, VdTextField },
    setup: () => ({ options, onSubmit }),
    template: `
      <form novalidate @submit="onSubmit">
        <VdRadioGroup legend="Velg abonnement" :options="options" required />
        <VdTextField label="E-post" type="email" model-value="ikke en adresse" required />
        <button>Send</button>
      </form>
    `,
  })
  await screen.getByRole('button', { name: 'Send' }).click()
  expect(onSubmit).toHaveBeenCalledOnce()
})

test('requiredText and errorPrefix replace the default wording', async () => {
  const screen = await render(VdRadioGroup, {
    props: { legend: 'Choose a plan', options, required: true, requiredText: 'required', error: 'Choose a plan.', errorPrefix: 'Error' },
  })
  const group = screen.getByRole('radiogroup', { name: 'Choose a plan (required)' })
  await expect.element(group).toHaveAccessibleDescription('Error: Choose a plan.')
  expect(group.element().textContent).not.toContain('må velges')
  expect(group.element().textContent).not.toContain('Feil')
})

test('focus() puts focus on the chosen radio, or on the first one that can be chosen', async () => {
  const chosen = ref<InstanceType<typeof VdRadioGroup> | null>(null)
  const none = ref<InstanceType<typeof VdRadioGroup> | null>(null)
  const screen = await render({
    components: { VdRadioGroup },
    setup: () => ({
      chosen,
      none,
      options,
      firstDisabled: [
        { value: 'a', label: 'Utsolgt', disabled: true },
        { value: 'b', label: 'Ledig' },
        { value: 'c', label: 'Også ledig' },
      ],
    }),
    template: `
      <VdRadioGroup ref="chosen" legend="Valgt" :options="options" model-value="m" />
      <VdRadioGroup ref="none" legend="Ikke valgt" :options="firstDisabled" />
    `,
  })
  chosen.value!.focus()
  await expect.element(screen.getByRole('radio', { name: 'Varde 15 GB' })).toHaveFocus()
  none.value!.focus()
  await expect.element(screen.getByRole('radio', { name: 'Ledig', exact: true })).toHaveFocus()
})

test('blur is emitted when focus leaves the group, and not when it moves between its radios', async () => {
  const onBlur = vi.fn()
  const screen = await render({
    components: { VdRadioGroup },
    setup: () => ({ options, onBlur }),
    template: '<VdRadioGroup legend="Velg" :options="options" model-value="s" @blur="onBlur" /><button>Neste</button>',
  })
  await userEvent.tab()
  await expect.element(screen.getByRole('radio', { name: 'Varde 5 GB' })).toHaveFocus()
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(screen.getByRole('radio', { name: 'Varde 15 GB' })).toHaveFocus()
  expect(onBlur).not.toHaveBeenCalled()
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Neste' })).toHaveFocus()
  expect(onBlur).toHaveBeenCalledOnce()
  expect(onBlur.mock.calls[0]![0]).toBeInstanceOf(FocusEvent)
})

// A window that loses focus sends `focusout` with nowhere named, and the radio is still the
// document's active element: it has focus again when the window does.
test('blur is not emitted when the window loses focus and a radio of the group keeps it', async () => {
  const onBlur = vi.fn()
  const screen = await render({
    components: { VdRadioGroup },
    setup: () => ({ options, onBlur }),
    template: '<VdRadioGroup legend="Velg" :options="options" model-value="s" @blur="onBlur" /><button>Neste</button>',
  })
  await userEvent.tab()
  const radio = screen.getByRole('radio', { name: 'Varde 5 GB' })
  await expect.element(radio).toHaveFocus()
  radio.element().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }))
  expect(document.activeElement).toBe(radio.element())
  expect(onBlur).not.toHaveBeenCalled()
  await userEvent.tab()
  await expect.element(screen.getByRole('button', { name: 'Neste' })).toHaveFocus()
  expect(onBlur).toHaveBeenCalledOnce()
})

test('a disabled option is natively disabled', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options } })
  await expect.element(screen.getByRole('radio', { name: 'Varde Fri' })).toBeDisabled()
  await expect.element(screen.getByRole('radio', { name: 'Varde 15 GB' })).toBeEnabled()
})

test('two groups do not share a name', async () => {
  const screen = await render({
    components: { VdRadioGroup },
    setup: () => ({ options }),
    template: '<VdRadioGroup legend="A" :options="options" /><VdRadioGroup legend="B" :options="options" />',
  })
  const names = new Set(screen.getByRole('radio').elements().map(el => (el as HTMLInputElement).name))
  expect(names.size).toBe(2)
})

test('a given name is the name of every input', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options, name: 'abonnement' } })
  expect(screen.getByRole('radio').elements().map(el => (el as HTMLInputElement).name)).toEqual(['abonnement', 'abonnement', 'abonnement'])
})

test('each radio is at least 24 by 24 CSS pixels and its label row at least 44 tall', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options } })
  for (const input of screen.getByRole('radio').elements()) {
    const box = input.getBoundingClientRect()
    expect(box.width).toBeGreaterThanOrEqual(24)
    expect(box.height).toBeGreaterThanOrEqual(24)
    expect(input.closest('label')!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
  }
})

test('horizontal lays the options out in a row', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options, direction: 'horizontal' } })
  const [first, second] = screen.getByRole('radio').elements()
  expect(second!.getBoundingClientRect().left).toBeGreaterThan(first!.getBoundingClientRect().left)
  expect(second!.getBoundingClientRect().top).toBe(first!.getBoundingClientRect().top)
})

test('shows a focus ring on keyboard focus', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options } })
  await userEvent.tab()
  const input = screen.getByRole('radio', { name: 'Varde 5 GB' })
  await expect.element(input).toHaveFocus()
  expect(getComputedStyle(input.element()).outlineStyle).toBe('solid')
})

const states = {
  components: { VdRadioGroup },
  setup: () => ({
    plain: [
      { value: 'a', label: 'Valgt' },
      { value: 'b', label: 'Ikke valgt' },
      { value: 'c', label: 'Utilgjengelig', disabled: true },
    ],
    chosenDisabled: [{ value: 'd', label: 'Valgt og utilgjengelig', disabled: true }],
    invalid: [
      { value: 'e', label: 'Valgt med feil' },
      { value: 'f', label: 'Ikke valgt med feil' },
      { value: 'g', label: 'Utilgjengelig med feil', disabled: true },
    ],
  }),
  template: `
    <VdRadioGroup legend="Vanlig" :options="plain" model-value="a" />
    <VdRadioGroup legend="Låst" :options="chosenDisabled" model-value="d" />
    <VdRadioGroup legend="Ugyldig" :options="invalid" model-value="e" error="Velg et abonnement." />
    <span style="color: GrayText">Systemfarge</span>
  `,
}

/** The signs of state that do not rest on colour: the border's width and style, and whether the dot is drawn. */
function signs(input: Element): { width: string; style: string; dot: boolean } {
  const border = getComputedStyle(input)
  const dot = getComputedStyle(input, '::before')
  return { width: border.borderTopWidth, style: border.borderTopStyle, dot: dot.content !== 'none' && Number.parseFloat(dot.borderTopWidth) > 0 }
}

test('chosen, error and disabled each have a sign that is not colour, and the signs combine', async () => {
  const screen = await render(states)
  const of = (name: string) => signs(screen.getByRole('radio', { name }).element())
  expect(of('Ikke valgt')).toEqual({ width: '1px', style: 'solid', dot: false })
  expect(of('Valgt')).toEqual({ width: '1px', style: 'solid', dot: true })
  expect(of('Utilgjengelig')).toEqual({ width: '1px', style: 'dashed', dot: false })
  expect(of('Valgt og utilgjengelig')).toEqual({ width: '1px', style: 'dashed', dot: true })
  expect(of('Ikke valgt med feil')).toEqual({ width: '2px', style: 'solid', dot: false })
  expect(of('Valgt med feil')).toEqual({ width: '2px', style: 'solid', dot: true })
})

test('in a group with an error every radio that can be chosen has the danger border, the chosen one too', async () => {
  const screen = await render(states)
  const border = (name: string) => getComputedStyle(screen.getByRole('radio', { name }).element()).borderTopColor
  expect(border('Ikke valgt med feil')).toBe(tokenColour('color-border-danger'))
  expect(border('Valgt med feil')).toBe(tokenColour('color-border-danger'))
  // Outside an error the chosen radio has the action border, and one that cannot be chosen keeps the plain one.
  expect(border('Valgt')).toBe(tokenColour('color-border-action'))
  expect(border('Utilgjengelig med feil')).toBe(tokenColour('color-border-strong'))
})

test('in forced colours the signs are the same, and disabled also takes the system colour for unavailable', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  const screen = await render(states)
  const input = (name: string) => screen.getByRole('radio', { name }).element()
  const of = (name: string) => signs(input(name))
  expect(of('Ikke valgt')).toEqual({ width: '1px', style: 'solid', dot: false })
  expect(of('Valgt')).toEqual({ width: '1px', style: 'solid', dot: true })
  expect(of('Utilgjengelig')).toEqual({ width: '1px', style: 'dashed', dot: false })
  expect(of('Valgt og utilgjengelig')).toEqual({ width: '1px', style: 'dashed', dot: true })
  expect(of('Ikke valgt med feil')).toEqual({ width: '2px', style: 'solid', dot: false })
  expect(of('Valgt med feil')).toEqual({ width: '2px', style: 'solid', dot: true })
  await expect.element(screen.getByText(/Velg et abonnement\./)).toBeVisible()

  const colours = (name: string) => [getComputedStyle(input(name)).borderTopColor, getComputedStyle(input(name).closest('label')!).color]
  const grayText = getComputedStyle(screen.getByText('Systemfarge').element()).color
  expect(colours('Utilgjengelig')).toEqual([grayText, grayText])
  expect(getComputedStyle(input('Valgt og utilgjengelig'), '::before').borderTopColor).toBe(grayText)
  expect(colours('Ikke valgt')).not.toContain(grayText)
  expect(colours('Valgt')).not.toContain(grayText)
})

test('an error that comes after the group is drawn is put in a polite live region that was already there', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options, error: '' } })
  const group = screen.getByRole('radiogroup')
  const region = screen.container.querySelector('[aria-live="polite"]')!
  expect(region).not.toBeNull()
  expect(region.textContent).toBe('')
  expect(region.getBoundingClientRect().height).toBe(0)
  await expect.element(group).not.toHaveAttribute('aria-describedby')
  await screen.rerender({ error: 'Velg et abonnement.' })
  expect(screen.container.querySelector('[aria-live="polite"]')).toBe(region)
  expect(region.textContent).toBe('Feil: Velg et abonnement.')
  expect(group.element().getAttribute('aria-describedby')).toBe(region.id)
  await expect.element(group).toHaveAttribute('aria-invalid', 'true')
})

test('the error region is read out as a whole, prefix and message together', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options } })
  expect(screen.container.querySelector('[aria-live="polite"]')!.getAttribute('aria-atomic')).toBe('true')
})

test('the legend, the labels, the descriptions and the error are hyphenated before a word is broken', async () => {
  const screen = await render(VdRadioGroup, {
    props: { legend: 'Velg abonnement', options, description: 'Du kan bytte når som helst.', error: 'Velg et abonnement.' },
  })
  for (const text of ['Velg abonnement', 'Du kan bytte når som helst.', 'Varde 5 GB', '299 kr i måneden', /Velg et abonnement\./])
    expect(getComputedStyle(screen.getByText(text).first().element()).hyphens, String(text)).toBe('auto')
})

test('an id the caller passes is the id of the fieldset', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options }, attrs: { id: 'abonnement' } })
  expect(document.querySelectorAll('#abonnement')).toHaveLength(1)
  expect(document.querySelector('#abonnement')).toBe(screen.getByRole('radiogroup').element())
})

test('ids the caller passes in aria-describedby are kept, first, before the description and the error', async () => {
  const screen = await render({
    components: { VdRadioGroup },
    setup: () => ({ options }),
    template: `
      <p id="hjelp">Gjelder hele bestillingen.</p>
      <VdRadioGroup legend="A" :options="options" aria-describedby="hjelp" />
      <VdRadioGroup legend="B" :options="options" aria-describedby="hjelp" description="Du kan bytte når som helst." error="Velg et abonnement." />
    `,
  })
  expect(screen.getByRole('radiogroup', { name: 'A' }).element().getAttribute('aria-describedby')).toBe('hjelp')
  const b = screen.getByRole('radiogroup', { name: 'B' })
  expect(b.element().getAttribute('aria-describedby')!.split(' ')).toHaveLength(3)
  await expect.element(b).toHaveAccessibleDescription('Gjelder hele bestillingen. Du kan bytte når som helst. Feil: Velg et abonnement.')
})

test('an option description is closer to its own label than to the next option', async () => {
  const screen = await render(VdRadioGroup, { props: { legend: 'Velg abonnement', options } })
  const text = (content: string) => {
    const range = document.createRange()
    range.selectNodeContents(screen.getByText(content).element())
    return range.getBoundingClientRect()
  }
  const own = text('299 kr i måneden').top - screen.getByRole('radio', { name: 'Varde 5 GB' }).element().getBoundingClientRect().bottom
  const next = screen.getByRole('radio', { name: 'Varde 15 GB' }).element().getBoundingClientRect().top - text('299 kr i måneden').bottom
  expect(own).toBeGreaterThanOrEqual(0)
  expect(next).toBeGreaterThan(own * 2)
})

test('a word longer than the room there is breaks, and nothing sticks out of what it sits in', async () => {
  const screen = await render({
    components: { VdRadioGroup },
    template: `
      <div data-testid="narrow" style="inline-size: 160px">
        <VdRadioGroup
          legend="Hvordan vil du ha abonnementsendringsbekreftelsen?"
          description="Gjelder alle abonnementsendringsbekreftelser."
          :options="[{ value: 'a', label: 'Send abonnementsendringsbekreftelsen', description: 'Sendes som abonnementsendringsbekreftelse.' }]"
          error="Velg en abonnementsendringsbekreftelse."
          required
        />
      </div>
    `,
  })
  const narrow = screen.getByTestId('narrow').element()
  expect(narrow.scrollWidth).toBeLessThanOrEqual(narrow.clientWidth)
})

testExamplesHaveNoAxeViolations(import.meta.glob('./examples/*.vue', { eager: true, import: 'default' }))
