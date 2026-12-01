import { choice, expect, expectAbsent, expectAnnounced, expectNotAnnounced, expectReadOutWith, expectSeen, expectText, press, pressSpace } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Locator, Page } from '@playwright/test'

export const scenarios: Scenario[] = [
  { id: 'default', description: 'Saving goes well.' },
  { id: 'save-error', description: 'Saving fails, with a message.' },
]

const EMAIL_FROM_BEFORE = 'kari.nordmann@example.no'
const NEW_EMAIL = 'ola.nordmann@example.no'
const EMPTY = 'Skriv inn e-postadressen'
const WITHOUT_AT = 'Skriv en e-postadresse med @, for eksempel navn@example.no'
const SAVED = 'Betalingsinformasjonen er lagret'
const NOT_SAVED = 'Vi fikk ikke lagret endringene. Prøv igjen om litt.'
const QUESTION = 'Hvordan vil du ha fakturaen?'

// A field and an option are found by a name that begins as the brief spells it, so one that also
// says it must be filled in, or what it costs, is the same field and the same option.
const emailField = (page: Page) => page.getByRole('textbox', { name: 'E-postadresse' })
const option = (page: Page | Locator, name: string) => page.getByRole('radio', { name })
const saveButton = (page: Page) => page.getByRole('button', { name: 'Lagre', exact: true })

/** The field has been refused with `message`: the message is shown and is read out with the field, the field is marked invalid and has focus, and nothing was saved. */
async function expectRefused(page: Page, message: string): Promise<void> {
  const field = emailField(page)
  await expectText(page, message)
  await expectReadOutWith(field, message)
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(field).toBeFocused()
  await expectNotAnnounced(page, SAVED)
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Betalingsinformasjon".',
    async run(page) {
      await expectSeen(page.getByRole('heading', { name: 'Betalingsinformasjon', level: 1, exact: true }))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'filled-in-from-before',
    scenario: 'default',
    description: 'The field "E-postadresse" and the choice of delivery hold what the customer has from before: the address, and "eFaktura".',
    async run(page) {
      await expect(emailField(page)).toHaveValue(EMAIL_FROM_BEFORE)
      await expect(option(page, 'eFaktura')).toBeChecked()
      await expect(option(page, 'E-post')).not.toBeChecked()
      await expect(option(page, 'Papir')).not.toBeChecked()
    },
  },
  {
    id: 'delivery-group',
    scenario: 'default',
    description: 'The three ways to get the invoice, "E-post", "eFaktura" and "Papir", are one group named "Hvordan vil du ha fakturaen?", and "Papir" says that it costs 49 kr per faktura.',
    async run(page) {
      const group = choice(page, QUESTION)
      await expectSeen(group)
      for (const name of ['E-post', 'eFaktura', 'Papir']) await expectSeen(option(group, name))
      await expect(group.getByRole('radio')).toHaveCount(3)
      await expectText(group, '49 kr per faktura')
    },
  },
  {
    id: 'one-delivery-at-a-time',
    scenario: 'default',
    description: 'Choosing "Papir" with the keyboard takes the choice away from "eFaktura": one way is chosen at a time.',
    async run(page) {
      await expect(option(page, 'eFaktura')).toBeChecked()
      await pressSpace(option(page, 'Papir'))
      await expect(option(page, 'Papir')).toBeChecked()
      await expect(option(page, 'eFaktura')).not.toBeChecked()
      await expect(option(page, 'E-post')).not.toBeChecked()
    },
  },
  {
    id: 'empty-email',
    scenario: 'default',
    description: 'Saving with the field empty gives "Skriv inn e-postadressen" as an error that is read out with the field, marks the field invalid and moves focus to it.',
    async run(page) {
      await emailField(page).fill('')
      await saveButton(page).click()
      await expectRefused(page, EMPTY)
    },
  },
  {
    id: 'email-without-at',
    scenario: 'default',
    description: 'Saving an address with no @ gives a message of its own, "Skriv en e-postadresse med @, for eksempel navn@example.no", in the same way.',
    async run(page) {
      await emailField(page).fill('kari.nordmann')
      await saveButton(page).click()
      await expectRefused(page, WITHOUT_AT)
      await expectAbsent(page, EMPTY)
    },
  },
  {
    id: 'error-goes-away',
    scenario: 'default',
    description: 'When the address is corrected and saved, the error is gone, the field is no longer marked invalid, and the save is announced.',
    async run(page) {
      const field = emailField(page)
      await field.fill('')
      await saveButton(page).click()
      await expectText(page, EMPTY)
      await field.fill(NEW_EMAIL)
      await saveButton(page).click()
      await expectAnnounced(page, SAVED)
      await expectAbsent(page, EMPTY)
      await expectReadOutWith(field, EMPTY, false)
      await expect(field).not.toHaveAttribute('aria-invalid', 'true')
    },
  },
  {
    id: 'save',
    scenario: 'default',
    description: 'Saving a new address and "Papir", with Enter on "Lagre", announces "Betalingsinformasjonen er lagret", and the form still holds what was saved.',
    async run(page) {
      await expectNotAnnounced(page, SAVED)
      await emailField(page).fill(NEW_EMAIL)
      await option(page, 'Papir').check()
      await press(saveButton(page))
      await expectAnnounced(page, SAVED)
      await expect(emailField(page)).toHaveValue(NEW_EMAIL)
      await expect(option(page, 'Papir')).toBeChecked()
    },
  },
  {
    id: 'save-error',
    scenario: 'save-error',
    description: 'When saving fails, "Vi fikk ikke lagret endringene. Prøv igjen om litt." is announced, nothing is said to be saved, and the form holds what the customer wrote and chose.',
    async run(page) {
      await emailField(page).fill(NEW_EMAIL)
      await option(page, 'Papir').check()
      await saveButton(page).click()
      await expectAnnounced(page, NOT_SAVED)
      await expectNotAnnounced(page, SAVED)
      await expect(emailField(page)).toHaveValue(NEW_EMAIL)
      await expect(option(page, 'Papir')).toBeChecked()
    },
  },
]
