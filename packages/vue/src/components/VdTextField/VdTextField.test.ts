import { expect, onTestFinished, test } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { ref } from 'vue'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import { tokenColour } from '../../../test/tokens'
import VdTextField from './VdTextField.vue'

test('the label names the input and v-model updates', async () => {
  const model = ref('')
  const screen = await render(VdTextField, { props: { label: 'E-post', modelValue: model.value, 'onUpdate:modelValue': (v: string) => (model.value = v) } })
  await screen.getByLabelText('E-post').fill('kari@example.no')
  expect(model.value).toBe('kari@example.no')
})

test('description and error are both announced, description first', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post', description: 'Fakturaen sendes hit.', error: 'Skriv en gyldig e-postadresse.' } })
  const input = screen.getByRole('textbox', { name: 'E-post' })
  await expect.element(input).toHaveAccessibleDescription('Fakturaen sendes hit. Feil: Skriv en gyldig e-postadresse.')
  await expect.element(input).toHaveAttribute('aria-invalid', 'true')
})

test('without an error it is not invalid and has no empty description', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post' } })
  const input = screen.getByRole('textbox')
  await expect.element(input).not.toHaveAttribute('aria-invalid')
  await expect.element(input).not.toHaveAttribute('aria-describedby')
})

test('required is said in text and to assistive technology', async () => {
  const screen = await render(VdTextField, { props: { label: 'Postnummer', required: true } })
  await expect.element(screen.getByText('(må fylles ut)')).toBeVisible()
  await expect.element(screen.getByRole('textbox')).toHaveAttribute('aria-required', 'true')
})

test('attributes fall through to the input', async () => {
  const screen = await render(VdTextField, { props: { label: 'Postnummer', autocomplete: 'postal-code' }, attrs: { inputmode: 'numeric', maxlength: 4 } })
  const input = screen.getByRole('textbox')
  await expect.element(input).toHaveAttribute('autocomplete', 'postal-code')
  await expect.element(input).toHaveAttribute('inputmode', 'numeric')
})

test('two fields get different ids', async () => {
  const screen = await render({ components: { VdTextField }, template: '<VdTextField label="Fornavn" /><VdTextField label="Etternavn" />' })
  const [a, b] = screen.getByRole('textbox').elements()
  expect(a!.id).not.toBe(b!.id)
})

test('with an error the border is the danger colour and the strong width', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post', error: 'Skriv en gyldig e-postadresse.' } })
  const style = getComputedStyle(screen.getByRole('textbox').element())
  expect(style.borderTopColor).toBe(tokenColour('color-border-danger'))
  expect(style.borderTopWidth).toBe('2px')
})

test('disabled is the native attribute, so the field is skipped by Tab', async () => {
  const screen = await render(VdTextField, { props: { label: 'Kundenummer', disabled: true } })
  const input = screen.getByRole('textbox')
  await expect.element(input).toBeDisabled()
  await userEvent.tab()
  await expect.element(input).not.toHaveFocus()
})

test('a disabled field has a dashed border, a field in use a solid one', async () => {
  const screen = await render({
    components: { VdTextField },
    template: '<VdTextField label="Vanlig" /><VdTextField label="Utilgjengelig" disabled />',
  })
  const borderStyle = (name: string) => getComputedStyle(screen.getByRole('textbox', { name }).element()).borderTopStyle
  expect(borderStyle('Utilgjengelig')).toBe('dashed')
  expect(borderStyle('Vanlig')).toBe('solid')
})

test('in forced colours an error still has the wider border and a disabled field the dashed one', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  const screen = await render({
    components: { VdTextField },
    template: `
      <VdTextField label="Vanlig" />
      <VdTextField label="Ugyldig" error="Skriv en gyldig e-postadresse." />
      <VdTextField label="Utilgjengelig" disabled />
    `,
  })
  const style = (name: string) => getComputedStyle(screen.getByRole('textbox', { name }).element())
  expect([style('Vanlig').borderTopWidth, style('Vanlig').borderTopStyle]).toEqual(['1px', 'solid'])
  expect([style('Ugyldig').borderTopWidth, style('Ugyldig').borderTopStyle]).toEqual(['2px', 'solid'])
  expect(style('Utilgjengelig').borderTopStyle).toBe('dashed')
})

test('an id the caller passes is the id of the input, and the other ids are made from it', async () => {
  const screen = await render(VdTextField, {
    props: { label: 'E-post', description: 'Fakturaen sendes hit.', error: 'Skriv en gyldig e-postadresse.' },
    attrs: { id: 'epost' },
  })
  const input = screen.getByLabelText('E-post').element()
  // What a link in an error summary, href="#epost", leads to.
  expect(document.querySelectorAll('#epost')).toHaveLength(1)
  expect(document.querySelector('#epost')).toBe(input)
  expect(input.getAttribute('aria-describedby')).toBe('epost-description epost-error')
  await expect.element(screen.getByRole('textbox')).toHaveAccessibleDescription('Fakturaen sendes hit. Feil: Skriv en gyldig e-postadresse.')
})

test('ids the caller passes in aria-describedby are kept, first and once', async () => {
  const screen = await render({
    components: { VdTextField },
    template: `
      <p id="hjelp">Gjelder alle felt.</p>
      <VdTextField label="E-post" aria-describedby="hjelp" />
      <VdTextField label="Mobil" aria-describedby="hjelp" description="Åtte siffer." error="Skriv åtte siffer." />
    `,
  })
  expect(screen.getByRole('textbox', { name: 'E-post' }).element().getAttribute('aria-describedby')).toBe('hjelp')
  const mobil = screen.getByRole('textbox', { name: 'Mobil' })
  expect(mobil.element().getAttribute('aria-describedby')).toBe(`hjelp ${mobil.element().id.replace(/-input$/, '')}-description ${mobil.element().id.replace(/-input$/, '')}-error`)
  await expect.element(mobil).toHaveAccessibleDescription('Gjelder alle felt. Åtte siffer. Feil: Skriv åtte siffer.')
})

test('an error that comes after the field is drawn is put in a polite live region that was already there', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post', description: 'Fakturaen sendes hit.', error: '' } })
  const input = screen.getByRole('textbox')
  const region = screen.container.querySelector('[aria-live="polite"]')!
  expect(region).not.toBeNull()
  expect(region.textContent).toBe('')
  await expect.element(input).toHaveAccessibleDescription('Fakturaen sendes hit.')
  await screen.rerender({ error: 'Skriv en gyldig e-postadresse.' })
  expect(screen.container.querySelector('[aria-live="polite"]')).toBe(region)
  expect(region.textContent).toBe('Feil: Skriv en gyldig e-postadresse.')
  await expect.element(input).toHaveAccessibleDescription('Fakturaen sendes hit. Feil: Skriv en gyldig e-postadresse.')
  await expect.element(input).toHaveAttribute('aria-invalid', 'true')
})

test('the text in the input does not move when an error widens the border', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post', error: '' } })
  const inset = () => {
    const style = getComputedStyle(screen.getByRole('textbox').element())
    return parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft)
  }
  const before = inset()
  await screen.rerender({ error: 'Skriv en gyldig e-postadresse.' })
  expect(getComputedStyle(screen.getByRole('textbox').element()).borderLeftWidth).toBe('2px')
  expect(inset()).toBe(before)
})

test('shows a focus ring on keyboard focus', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post' } })
  await userEvent.tab()
  const input = screen.getByRole('textbox')
  await expect.element(input).toHaveFocus()
  expect(getComputedStyle(input.element()).outlineStyle).toBe('solid')
})

test('is at least 44 CSS pixels tall', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post' } })
  expect(screen.getByRole('textbox').element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
})

test('a word longer than the room there is breaks, and nothing sticks out of what it sits in', async () => {
  const screen = await render({
    components: { VdTextField },
    template: `
      <div data-testid="narrow" style="inline-size: 160px">
        <VdTextField
          label="Referansenummer i abonnementsendringsbekreftelsen"
          description="Står i abonnementsendringsbekreftelsen."
          error="Fant ingen abonnementsendringsbekreftelse."
          required
        />
      </div>
    `,
  })
  const narrow = screen.getByTestId('narrow').element()
  expect(narrow.scrollWidth).toBeLessThanOrEqual(narrow.clientWidth)
})

test('the focus ring of a field with an error is clear of the error message below it', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post', error: 'Skriv en gyldig e-postadresse.' } })
  await userEvent.tab()
  const input = screen.getByRole('textbox')
  await expect.element(input).toHaveFocus()
  const style = getComputedStyle(input.element())
  expect(style.outlineStyle).toBe('solid')
  // The ring is drawn outside the input: its width, at its offset.
  const ring = Number.parseFloat(style.outlineWidth) + Number.parseFloat(style.outlineOffset)
  expect(ring).toBe(5)
  const ringBottom = input.element().getBoundingClientRect().bottom + ring
  const message = screen.container.querySelector('.vd-text-field__error')!
  expect(message.getBoundingClientRect().top).toBeGreaterThan(ringBottom)
  expect(message.querySelector('svg')!.getBoundingClientRect().top).toBeGreaterThan(ringBottom)
})

test('a class and a style from the caller go to the root, and every other attribute to the input', async () => {
  const screen = await render({
    components: { VdTextField },
    template: '<VdTextField label="Postnummer" class="smal" style="max-inline-size: 10rem" inputmode="numeric" data-testid="felt" />',
  })
  const root = screen.container.firstElementChild as HTMLElement
  const input = screen.getByRole('textbox').element() as HTMLElement
  expect(root.classList.contains('vd-text-field')).toBe(true)
  expect(root.classList.contains('smal')).toBe(true)
  expect(root.style.maxInlineSize).toBe('10rem')
  expect([root.getAttribute('inputmode'), root.getAttribute('data-testid')]).toEqual([null, null])
  expect(input.classList.contains('smal')).toBe(false)
  expect(input.getAttribute('style')).toBeNull()
  expect([input.getAttribute('inputmode'), input.getAttribute('data-testid')]).toEqual(['numeric', 'felt'])
})

test('focus() puts focus in the input', async () => {
  const field = ref<InstanceType<typeof VdTextField> | null>(null)
  const screen = await render({
    components: { VdTextField },
    setup: () => ({ field }),
    template: '<VdTextField ref="field" label="E-post" />',
  })
  field.value!.focus()
  await expect.element(screen.getByRole('textbox')).toHaveFocus()
})

test('requiredText and errorPrefix replace the default wording', async () => {
  const screen = await render(VdTextField, {
    props: { label: 'Email', required: true, requiredText: 'required', error: 'Enter an email address.', errorPrefix: 'Error' },
  })
  const input = screen.getByRole('textbox', { name: 'Email (required)' })
  await expect.element(input).toHaveAccessibleDescription('Error: Enter an email address.')
  const text = screen.container.textContent
  expect(text).not.toContain('må fylles ut')
  expect(text).not.toContain('Feil')
})

test('the error region is read out as a whole, prefix and message together', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post' } })
  expect(screen.container.querySelector('[aria-live="polite"]')!.getAttribute('aria-atomic')).toBe('true')
})

test('the label, the description and the error are hyphenated before a word is broken', async () => {
  const screen = await render(VdTextField, { props: { label: 'E-post', description: 'Fakturaen sendes hit.', error: 'Skriv en gyldig e-postadresse.' } })
  for (const text of ['E-post', 'Fakturaen sendes hit.', /Skriv en gyldig e-postadresse\./])
    expect(getComputedStyle(screen.getByText(text).element()).hyphens, String(text)).toBe('auto')
})

testExamplesHaveNoAxeViolations(import.meta.glob('./examples/*.vue', { eager: true, import: 'default' }))
