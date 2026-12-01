import { expect, expectAbsent, expectAnnounced, expectListed, expectNoText, expectNotAnnounced, expectReadOutWith, expectSeen, expectText, placeOf, press, textOf } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Locator, Page } from '@playwright/test'

export const scenarios: Scenario[] = [
  { id: 'default', description: 'The family has three members.' },
  { id: 'empty', description: 'The customer is alone in the family.' },
  { id: 'full', description: 'The family has five members, and no more can be added.' },
]

/** The members of the data, in order, with what is said of each. */
const MEMBERS = [
  ['Kari Nordmann', '412 34 567', '12,5 GB brukt'],
  ['Jonas Nordmann', '928 11 406', '6 GB brukt'],
  ['Ingrid Nordmann', '475 60 139', '3,5 GB brukt'],
  ['Emil Nordmann', '936 20 874', '9,5 GB brukt'],
  ['Sofie Nordmann', '401 77 215', '14 GB brukt'],
] as const
/** The member the checks add: the name, the number as it is typed and as it is shown. */
const NEW = { name: 'Nora Nordmann', typed: '98765432', typedWithSpaces: '987 65 432', shown: '987 65 432' }
/** The new member as one of the members: its name and its number. */
const NEW_MEMBER = [NEW.name, NEW.shown] as const
const ADDED = 'Nora Nordmann er lagt til i familien.'
const NO_NAME = 'Skriv inn navnet'
const NO_NUMBER = 'Skriv inn mobilnummeret'
const WRONG_NUMBER = 'Mobilnummeret skal ha åtte sifre'
// The text may be one line, or a name and a value in two elements: the colon may be left out.
const USED_BY_ALL = (used: string) => `Brukt av familien denne måneden: ${used} GB av 50 GB`
/** What every member's usage ends in, and so what tells an item or a row of a member from any other. */
const A_USAGE = 'GB brukt'
const FULL = 'Familien er full. Dere kan være fem som deler data.'

const addButton = (page: Page) => page.getByRole('button', { name: 'Legg til medlem', exact: true })
// A field is found by a name that begins as the brief spells it, so one that also says it must be
// filled in is the same field.
const nameField = (page: Page) => page.getByRole('textbox', { name: 'Navn' })
const numberField = (page: Page) => page.getByRole('textbox', { name: 'Mobilnummer' })
const submitButton = (page: Page) => page.getByRole('button', { name: 'Legg til', exact: true })
const cancelButton = (page: Page) => page.getByRole('button', { name: 'Avbryt', exact: true })

/** The page lists exactly these members, in this order, each with its name, its number and its usage in an item or a row of its own. */
async function expectMembers(page: Page, members: readonly (readonly string[])[]): Promise<void> {
  await expectListed(page, members, [A_USAGE])
}

/**
 * The mobile numbers of the members the page shows, in the order it shows them. It tells who is
 * on the page without regard to how the members are laid out: that each has an item or a row of
 * its own is a check of its own. Read once: wrap it in `expect.poll`.
 */
async function numbersShown(page: Page): Promise<string[]> {
  const text = await textOf(page)
  return [...MEMBERS.map(([, number]) => number), NEW.shown]
    .map((number) => ({ number, place: placeOf(text, number) }))
    .filter(({ place }) => place !== -1)
    .sort((a, b) => a.place - b.place)
    .map(({ number }) => number)
}

const numbersOf = (members: readonly (readonly string[])[]) => members.map(([, number]) => number)

/** Presses "Legg til medlem", with the pointer or with the keyboard, and waits for the form it opens. */
async function open(page: Page, how: 'pointer' | 'keyboard' = 'pointer'): Promise<void> {
  await expect(nameField(page)).toHaveCount(0)
  if (how === 'pointer') await addButton(page).click()
  else await press(addButton(page))
  await expectSeen(nameField(page))
  await expectSeen(numberField(page))
}

/** A field has been refused with `message`: the message is shown and is read out with the field, and the field is marked invalid. */
async function expectRefused(page: Page, field: Locator, message: string): Promise<void> {
  await expectText(page, message)
  await expectReadOutWith(field, message)
  await expect(field).toHaveAttribute('aria-invalid', 'true')
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Del data med familien".',
    async run(page) {
      await expectSeen(page.getByRole('heading', { name: 'Del data med familien', level: 1, exact: true }))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'members',
    scenario: 'default',
    description: 'The three members are listed in order, each in an item or a row of its own with the name, the mobile number and the usage, such as "12,5 GB brukt".',
    async run(page) {
      await expectMembers(page, MEMBERS.slice(0, 3))
    },
  },
  {
    id: 'family-usage',
    scenario: 'default',
    description: 'The usage of the whole family is in text: "Brukt av familien denne måneden: 22 GB av 50 GB".',
    async run(page) {
      await expectText(page, USED_BY_ALL('22'))
    },
  },
  {
    id: 'alone',
    scenario: 'empty',
    description: 'A customer who is alone in the family is the only member listed, is told "Du deler ikke data med noen ennå.", and can add a member.',
    async run(page) {
      await expect.poll(() => numbersShown(page)).toEqual(numbersOf(MEMBERS.slice(0, 1)))
      await expectText(page, 'Kari Nordmann')
      await expectText(page, 'Du deler ikke data med noen ennå.')
      await expectText(page, USED_BY_ALL('12,5'))
      await expect(addButton(page)).toBeEnabled()
    },
  },
  {
    id: 'add-opens-form',
    scenario: 'default',
    description: 'There is no form from the start. Enter on "Legg til medlem" shows the fields "Navn" and "Mobilnummer" with the buttons "Legg til" and "Avbryt", and moves keyboard focus to "Navn".',
    async run(page) {
      await expectSeen(addButton(page))
      await expect(numberField(page)).toHaveCount(0)
      await open(page, 'keyboard')
      await expectSeen(submitButton(page))
      await expectSeen(cancelButton(page))
      await expect(nameField(page)).toBeFocused()
      await expect(nameField(page)).toHaveValue('')
      await expect(numberField(page)).toHaveValue('')
    },
  },
  {
    id: 'empty-fields',
    scenario: 'default',
    description: 'Pressing "Legg til" with both fields empty gives "Skriv inn navnet" and "Skriv inn mobilnummeret", each as an error that is read out with its field, marks both fields invalid, moves focus to "Navn", and adds no one.',
    async run(page) {
      await open(page)
      await submitButton(page).click()
      await expectRefused(page, nameField(page), NO_NAME)
      await expectRefused(page, numberField(page), NO_NUMBER)
      await expect(nameField(page)).toBeFocused()
      await expectNotAnnounced(page, 'er lagt til i familien')
    },
  },
  {
    id: 'wrong-number',
    scenario: 'default',
    description: 'A mobile number that is not eight digits, seven digits, nine digits or eight letters, gives "Mobilnummeret skal ha åtte sifre" as an error that is read out with that field and moves focus to it. The name, which is filled in, has no error.',
    async run(page) {
      await open(page)
      await nameField(page).fill(NEW.name)
      for (const wrong of ['9876543', '987654321', 'abcdefgh']) {
        await numberField(page).fill(wrong)
        await submitButton(page).click()
        await expectRefused(page, numberField(page), WRONG_NUMBER)
        await expect(numberField(page)).toBeFocused()
        await expectAbsent(page, NO_NUMBER)
        await expectAbsent(page, NO_NAME)
        await expect(nameField(page)).not.toHaveAttribute('aria-invalid', 'true')
        await expectNotAnnounced(page, ADDED)
        await expect(nameField(page)).toHaveValue(NEW.name)
      }
    },
  },
  {
    id: 'add',
    scenario: 'default',
    description: 'With the keyboard alone, a name and eight digits add the member: the form goes away, and "Nora Nordmann" is last among the members, with the number as "987 65 432" and "0 GB brukt".',
    async run(page) {
      await open(page, 'keyboard')
      await nameField(page).fill(NEW.name)
      await numberField(page).fill(NEW.typed)
      await press(submitButton(page))
      await expect(nameField(page)).toHaveCount(0)
      await expect.poll(() => numbersShown(page)).toEqual(numbersOf([...MEMBERS.slice(0, 3), NEW_MEMBER]))
      await expectText(page, NEW.name)
      // The usage of the new member: "0 GB brukt", which is not the end of another amount.
      await expectText(page, '0 GB brukt')
    },
  },
  {
    id: 'add-is-announced',
    scenario: 'default',
    description: 'When the member is added, "Nora Nordmann er lagt til i familien." is announced. Nothing is announced before.',
    async run(page) {
      await open(page)
      await expectNotAnnounced(page, ADDED)
      await nameField(page).fill(NEW.name)
      await numberField(page).fill(NEW.typed)
      await submitButton(page).click()
      await expectAnnounced(page, ADDED)
    },
  },
  {
    id: 'number-with-spaces',
    scenario: 'default',
    description: 'A mobile number typed with spaces, "987 65 432", is eight digits and is accepted.',
    async run(page) {
      await open(page)
      await nameField(page).fill(NEW.name)
      await numberField(page).fill(NEW.typedWithSpaces)
      await submitButton(page).click()
      await expect(nameField(page)).toHaveCount(0)
      await expect.poll(() => numbersShown(page)).toEqual(numbersOf([...MEMBERS.slice(0, 3), NEW_MEMBER]))
      await expectText(page, NEW.name)
    },
  },
  {
    id: 'cancel',
    scenario: 'default',
    description: 'With the keyboard alone, Enter on "Avbryt" takes the form away and adds no one: the three members are listed as before, and keyboard focus is back on "Legg til medlem".',
    async run(page) {
      await open(page, 'keyboard')
      await nameField(page).fill(NEW.name)
      await numberField(page).fill(NEW.typed)
      await press(cancelButton(page))
      await expect(nameField(page)).toHaveCount(0)
      await expect.poll(() => numbersShown(page)).toEqual(numbersOf(MEMBERS.slice(0, 3)))
      await expectNoText(page, NEW.name)
      await expect(addButton(page)).toBeFocused()
      await expectNotAnnounced(page, ADDED)
    },
  },
  {
    id: 'full',
    scenario: 'full',
    description: 'With five members the page says why no more can be added, "Familien er full. Dere kan være fem som deler data.", and "Legg til medlem" is gone or cannot be used: pressing it shows no form.',
    async run(page) {
      await expect.poll(() => numbersShown(page)).toEqual(numbersOf(MEMBERS))
      await expectText(page, FULL)
      // The button may be left out. One that is there says that it cannot be used, and does nothing.
      if ((await addButton(page).count()) > 0) {
        await expect(addButton(page)).toBeDisabled()
        await addButton(page).click({ force: true })
      }
      await expect(nameField(page)).toHaveCount(0)
      await expect(numberField(page)).toHaveCount(0)
    },
  },
]
