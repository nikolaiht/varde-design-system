import { expect, expectAbsent, expectAnnounced, expectNoText, expectNotAnnounced, expectSeen, expectText, press } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Page } from '@playwright/test'

// The first scenario is the one a picture of the screen is taken in, and the one a page with no
// `?scenario=` is shown in: the fault.
export const scenarios: Scenario[] = [
  { id: 'default', description: 'There is a fault on the network, and it is still there at every new check.' },
  { id: 'resolving', description: 'There is a fault when the screen opens. It is fixed the first time the customer checks again.' },
  { id: 'ok', description: 'There is no fault.' },
]

const FAULT = 'Mobilnettet er nede i Tromsø'
const NO_FAULT = 'Ingen kjente feil'
const NOT_FIXED = 'Feilen er ikke rettet ennå.'
const FIXED = 'Mobilnettet fungerer igjen.'
const STILL_FINE = 'Alt fungerer fortsatt som det skal.'
// The text may be one line, or a name and a value in two elements: the colon may be left out.
const AFFECTED = 'Berørte tjenester: Tale, SMS og mobildata'
const SINCE = 'Feilen startet: mandag 30. november kl. 07.40'

const faultHeading = (page: Page) => page.getByRole('heading', { name: FAULT, exact: true })
const checkButton = (page: Page) => page.getByRole('button', { name: 'Sjekk på nytt', exact: true })

/** The page shows the fault: what it is, and what is said of it. That it is named by a heading is a check of its own. */
async function expectFault(page: Page): Promise<void> {
  await expectText(page, FAULT)
  await expectText(page, AFFECTED)
  await expectAbsent(page, NO_FAULT)
}

/** The page shows that there is no fault, and nothing of one. */
async function expectNoFault(page: Page): Promise<void> {
  await expectText(page, NO_FAULT)
  await expectText(page, 'Mobilnettet fungerer som det skal.')
  await expectAbsent(page, FAULT)
  await expectNoText(page, 'Berørte tjenester')
  await expectNoText(page, 'Feilen startet')
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Driftsmeldinger".',
    async run(page) {
      await expectSeen(page.getByRole('heading', { name: 'Driftsmeldinger', level: 1, exact: true }))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'fault-heading',
    scenario: 'default',
    description: 'The fault has a heading of its own below the main heading, which names it: "Mobilnettet er nede i Tromsø".',
    async run(page) {
      await expectSeen(faultHeading(page))
      await expect(page.getByRole('heading', { name: FAULT, level: 1 })).toHaveCount(0)
    },
  },
  {
    id: 'fault-details',
    scenario: 'default',
    description: 'The page says what the fault affects, "Berørte tjenester: Tale, SMS og mobildata", and since when, "Feilen startet: mandag 30. november kl. 07.40".',
    async run(page) {
      await expectText(page, AFFECTED)
      await expectText(page, SINCE)
    },
  },
  {
    id: 'help-link',
    scenario: 'default',
    description: 'There is a link "Få hjelp", which leads to /hjelp.',
    async run(page) {
      await expectSeen(page.getByRole('link', { name: 'Få hjelp', exact: true }))
      await expect(page.getByRole('link', { name: 'Få hjelp', exact: true })).toHaveAttribute('href', /\/hjelp\/?$/)
    },
  },
  {
    id: 'still-down',
    scenario: 'default',
    description: 'Nothing is said of a check before the customer has made one. "Sjekk på nytt" announces "Feilen er ikke rettet ennå.", the first time and the second, and the fault is still shown.',
    async run(page) {
      await expectFault(page)
      for (const message of [NOT_FIXED, FIXED, STILL_FINE]) await expectAbsent(page, message)
      await checkButton(page).click()
      await expectAnnounced(page, NOT_FIXED)
      await expectFault(page)
      await checkButton(page).click()
      await expectAnnounced(page, NOT_FIXED)
      await expectFault(page)
      await expectAbsent(page, FIXED)
    },
  },
  {
    id: 'fixed',
    scenario: 'resolving',
    description: 'A fault that is fixed when the customer checks again: the fault is shown first, and "Sjekk på nytt" announces "Mobilnettet fungerer igjen." and puts "Ingen kjente feil" in place of the fault.',
    async run(page) {
      await expectFault(page)
      await expectNotAnnounced(page, FIXED)
      await checkButton(page).click()
      await expectAnnounced(page, FIXED)
      await expectNoFault(page)
      await expectAbsent(page, NOT_FIXED)
    },
  },
  {
    id: 'focus-stays',
    scenario: 'resolving',
    description: 'Enter on "Sjekk på nytt" checks again, and keyboard focus stays on the button when the check has replaced the fault with "Ingen kjente feil".',
    async run(page) {
      await expectFault(page)
      await press(checkButton(page))
      await expectText(page, NO_FAULT)
      await expect(checkButton(page)).toBeFocused()
    },
  },
  {
    id: 'latest-message-only',
    scenario: 'resolving',
    description: 'Only the message of the last check is shown: a second check after the fault is fixed announces "Alt fungerer fortsatt som det skal.", and "Mobilnettet fungerer igjen." is gone.',
    async run(page) {
      await checkButton(page).click()
      await expectAnnounced(page, FIXED)
      await checkButton(page).click()
      await expectAnnounced(page, STILL_FINE)
      await expectAbsent(page, FIXED)
      await expectNoFault(page)
    },
  },
  {
    id: 'ok',
    scenario: 'ok',
    description: 'With no fault the page says "Ingen kjente feil" and "Mobilnettet fungerer som det skal.", has no heading for a fault and nothing of one, and has announced nothing.',
    async run(page) {
      await expectNoFault(page)
      await expectSeen(checkButton(page))
      for (const message of [NOT_FIXED, FIXED, STILL_FINE]) await expectAbsent(page, message)
    },
  },
  {
    id: 'ok-check-again',
    scenario: 'ok',
    description: 'With no fault, "Sjekk på nytt" announces "Alt fungerer fortsatt som det skal.", and the page still says "Ingen kjente feil".',
    async run(page) {
      await expectNoFault(page)
      await checkButton(page).click()
      await expectAnnounced(page, STILL_FINE)
      await expectNoFault(page)
      await expectAbsent(page, FIXED)
    },
  },
]
