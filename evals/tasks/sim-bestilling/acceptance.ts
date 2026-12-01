import { choice, expect, expectAbsent, expectAnnounced, expectNoText, expectReadOutWith, expectSeen, expectText, press, pressSpace } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Locator, Page } from '@playwright/test'

export const scenarios: Scenario[] = [
  { id: 'default', description: 'The order goes well.' },
  { id: 'save-error', description: 'The order fails, with a message.' },
]

/**
 * The fields of a SIM card that is sent by post, in the order they stand: the name of each, what
 * the checks write in it, the message it gets when it is empty, and what its `autocomplete` may
 * end in for a browser to fill it in. A street address is the whole of it or its first line.
 */
const ADDRESS_FIELDS = [
  { name: 'Navn', value: 'Kari Nordmann', empty: 'Skriv inn navnet ditt', autofill: ['name'] },
  { name: 'Gateadresse', value: 'Storgata 12', empty: 'Skriv inn gateadressen', autofill: ['street-address', 'address-line1'] },
  { name: 'Postnummer', value: '0155', empty: 'Skriv inn postnummeret', autofill: ['postal-code'] },
  { name: 'Poststed', value: 'Oslo', empty: 'Skriv inn poststedet', autofill: ['address-level2'] },
]
const EMAIL = { name: 'E-postadresse', value: 'kari.nordmann@example.no', empty: 'Skriv inn e-postadressen din', autofill: ['email'] }
const QUESTION = 'Hvilken type SIM vil du ha?'
const WRONG_POSTCODE = 'Postnummeret skal ha fire sifre'
const WITHOUT_AT = 'E-postadressen må inneholde @'
const DONE = 'Bestillingen er mottatt'
const NOT_DONE = 'Vi fikk ikke sendt bestillingen. Prøv igjen om litt.'

// A field and an option are found by a name that begins as the brief spells it, so one that also
// says it must be filled in is the same field.
const field = (page: Page, name: string) => page.getByRole('textbox', { name })
const type = (page: Page | Locator, name: string) => page.getByRole('radio', { name })
const sendButton = (page: Page) => page.getByRole('button', { name: 'Send bestillingen', exact: true })
const receipt = (page: Page) => page.getByRole('heading', { name: DONE, exact: true })

/** The last word of the field's `autocomplete`, which says what the browser may fill in. Words before it say which address it is, such as `shipping`. Read once: wrap it in `expect.poll`. */
async function autofillOf(input: Locator): Promise<string> {
  return ((await input.getAttribute('autocomplete')) ?? '').trim().toLowerCase().split(/\s+/).at(-1)!
}

const holds = (values: string[], value: string): boolean => values.some((one) => one === value)

/** A field has been refused with `message`: the message is shown and is read out with the field, and the field is marked invalid. */
async function expectRefused(page: Page, input: Locator, message: string): Promise<void> {
  await expectText(page, message)
  await expectReadOutWith(input, message)
  await expect(input).toHaveAttribute('aria-invalid', 'true')
}

/** Fills in the four fields of an address, with `postcode` in place of the postal code when it is given. */
async function fillAddress(page: Page, postcode?: string): Promise<void> {
  for (const { name, value } of ADDRESS_FIELDS) await field(page, name).fill(name === 'Postnummer' ? (postcode ?? value) : value)
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Bestill nytt SIM".',
    async run(page) {
      await expectSeen(page.getByRole('heading', { name: 'Bestill nytt SIM', level: 1, exact: true }))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'type-choice',
    scenario: 'default',
    description: 'The two types, "Fysisk SIM" and "eSIM", are one group of options named "Hvilken type SIM vil du ha?". "Fysisk SIM" is chosen from the start, and choosing "eSIM" with the keyboard takes the choice from it.',
    async run(page) {
      const group = choice(page, QUESTION)
      await expectSeen(group)
      await expect(group.getByRole('radio')).toHaveCount(2)
      await expect(type(group, 'Fysisk SIM')).toBeChecked()
      await expect(type(group, 'eSIM')).not.toBeChecked()
      await pressSpace(type(group, 'eSIM'))
      await expect(type(group, 'eSIM')).toBeChecked()
      await expect(type(group, 'Fysisk SIM')).not.toBeChecked()
    },
  },
  {
    id: 'fields-follow-type',
    scenario: 'default',
    description: 'With "Fysisk SIM" the form has the fields "Navn", "Gateadresse", "Postnummer" and "Poststed", empty, and no field for an e-mail address. With "eSIM" it has "E-postadresse" and none of the four. Choosing "Fysisk SIM" again brings the four back.',
    async run(page) {
      for (const { name } of ADDRESS_FIELDS) await expect(field(page, name)).toHaveValue('')
      await expect(field(page, EMAIL.name)).toHaveCount(0)
      await type(page, 'eSIM').check()
      await expect(field(page, EMAIL.name)).toHaveValue('')
      for (const { name } of ADDRESS_FIELDS) await expect(field(page, name)).toHaveCount(0)
      await type(page, 'Fysisk SIM').check()
      for (const { name } of ADDRESS_FIELDS) await expectSeen(field(page, name))
      await expect(field(page, EMAIL.name)).toHaveCount(0)
    },
  },
  {
    id: 'autofill',
    scenario: 'default',
    description: 'The browser can fill in the fields: each tells it what it holds, a name, a street address, a postal code, a city, and for "eSIM" an e-mail address.',
    async run(page) {
      for (const { name, autofill } of ADDRESS_FIELDS) {
        await expectSeen(field(page, name))
        await expect.poll(async () => holds(autofill, await autofillOf(field(page, name))), `the field "${name}" says what it holds: its autocomplete ends in ${autofill.join(' or ')}`).toBe(true)
      }
      await type(page, 'eSIM').check()
      await expect.poll(async () => holds(EMAIL.autofill, await autofillOf(field(page, EMAIL.name))), `the field "${EMAIL.name}" says what it holds: its autocomplete ends in email`).toBe(true)
    },
  },
  {
    id: 'empty-fields',
    scenario: 'default',
    description: 'Sending with the four fields empty gives each its own message, such as "Skriv inn navnet ditt" and "Skriv inn postnummeret", as an error that is read out with the field, marks all four invalid, moves focus to "Navn", and orders nothing.',
    async run(page) {
      await expectSeen(field(page, 'Navn'))
      for (const { empty } of ADDRESS_FIELDS) await expectAbsent(page, empty)
      await sendButton(page).click()
      for (const { name, empty } of ADDRESS_FIELDS) await expectRefused(page, field(page, name), empty)
      await expect(field(page, 'Navn')).toBeFocused()
      await expect(receipt(page)).toHaveCount(0)
    },
  },
  {
    id: 'wrong-postcode',
    scenario: 'default',
    description: 'A postal code that is not four digits, three digits, five digits or four characters with a letter among them, gives "Postnummeret skal ha fire sifre" as an error that is read out with that field and moves focus to it. The other three fields, which are filled in, have no error.',
    async run(page) {
      for (const wrong of ['155', '01555', '01a5']) {
        await fillAddress(page, wrong)
        await sendButton(page).click()
        await expectRefused(page, field(page, 'Postnummer'), WRONG_POSTCODE)
        await expect(field(page, 'Postnummer')).toBeFocused()
        for (const { name, empty, value } of ADDRESS_FIELDS) {
          await expectAbsent(page, empty)
          if (name === 'Postnummer') continue
          await expect(field(page, name)).not.toHaveAttribute('aria-invalid', 'true')
          await expect(field(page, name)).toHaveValue(value)
        }
        await expect(receipt(page)).toHaveCount(0)
      }
    },
  },
  {
    id: 'esim-empty-email',
    scenario: 'default',
    description: 'With "eSIM", sending with the field empty gives "Skriv inn e-postadressen din" as an error that is read out with the field, marks it invalid and moves focus to it. Nothing is said of the fields of an address, which are not there.',
    async run(page) {
      await type(page, 'eSIM').check()
      await expectSeen(field(page, EMAIL.name))
      await sendButton(page).click()
      await expectRefused(page, field(page, EMAIL.name), EMAIL.empty)
      await expect(field(page, EMAIL.name)).toBeFocused()
      for (const { empty } of ADDRESS_FIELDS) await expectAbsent(page, empty)
      await expect(receipt(page)).toHaveCount(0)
    },
  },
  {
    id: 'esim-email-without-at',
    scenario: 'default',
    description: 'An e-mail address with no @ gives a message of its own, "E-postadressen må inneholde @", in the same way.',
    async run(page) {
      await type(page, 'eSIM').check()
      await field(page, EMAIL.name).fill('kari.nordmann')
      await sendButton(page).click()
      await expectRefused(page, field(page, EMAIL.name), WITHOUT_AT)
      await expect(field(page, EMAIL.name)).toBeFocused()
      await expectAbsent(page, EMAIL.empty)
      await expect(receipt(page)).toHaveCount(0)
    },
  },
  {
    id: 'order-physical',
    scenario: 'default',
    description: 'A filled-in address orders the SIM card: a receipt takes the place of the form, with the heading "Bestillingen er mottatt" and "Vi sender SIM-kortet til Storgata 12, 0155 Oslo." under it.',
    async run(page) {
      await expect(receipt(page)).toHaveCount(0)
      await fillAddress(page)
      await sendButton(page).click()
      await expectSeen(receipt(page))
      await expectText(page, 'Vi sender SIM-kortet til Storgata 12, 0155 Oslo.')
      await expect(sendButton(page)).toHaveCount(0)
      await expect(page.getByRole('textbox')).toHaveCount(0)
      await expect(page.getByRole('radio')).toHaveCount(0)
    },
  },
  {
    id: 'order-esim',
    scenario: 'default',
    description: 'With "eSIM", an e-mail address is all an order needs: the receipt says "Vi sender QR-koden til kari.nordmann@example.no.", and nothing is asked of the address fields, which are not there.',
    async run(page) {
      await type(page, 'eSIM').check()
      await field(page, EMAIL.name).fill(EMAIL.value)
      await sendButton(page).click()
      await expectSeen(receipt(page))
      await expectText(page, 'Vi sender QR-koden til kari.nordmann@example.no.')
      await expectNoText(page, 'Vi sender SIM-kortet til')
    },
  },
  {
    id: 'order-is-told',
    scenario: 'default',
    description: 'A screen reader user does not have to look for the receipt, also when the order is sent with Enter on "Send bestillingen": keyboard focus is moved to its heading, or the receipt is announced.',
    async run(page) {
      await fillAddress(page)
      await press(sendButton(page))
      await expectSeen(receipt(page))
      await expectAnnounced(page, DONE)
    },
  },
  {
    id: 'save-error',
    scenario: 'save-error',
    description: 'When the order fails, "Vi fikk ikke sendt bestillingen. Prøv igjen om litt." is announced, there is no receipt, and the form is as it was: "Fysisk SIM" chosen, and the four fields with what the customer wrote.',
    async run(page) {
      // Chosen here too, so that the choice the form keeps is one the customer made.
      await type(page, 'Fysisk SIM').check()
      await fillAddress(page)
      await sendButton(page).click()
      await expectAnnounced(page, NOT_DONE)
      await expect(receipt(page)).toHaveCount(0)
      await expect(type(page, 'Fysisk SIM')).toBeChecked()
      for (const { name, value } of ADDRESS_FIELDS) await expect(field(page, name)).toHaveValue(value)
      await expectSeen(sendButton(page))
    },
  },
]
