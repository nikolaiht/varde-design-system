import { confirmation, controlsOf, expect, expectAbsent, expectAnnounced, expectAnsweredFirst, expectGaugeTexts, expectNoText, expectNotAnnounced, expectSeen, expectText, gauge, press } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Page } from '@playwright/test'

export const scenarios: Scenario[] = [
  { id: 'default', description: '41 % of the data is used.' },
  { id: 'threshold', description: 'Exactly 80 % of the data is used.' },
  { id: 'warning', description: '86 % of the data is used.' },
  { id: 'full', description: 'All of the data is used.' },
  { id: 'unknown', description: 'The usage is not available.' },
]

const WARNING = 'Du har snart brukt opp dataen'
const USED_UP = 'Dataen er brukt opp'
const NOT_AVAILABLE = 'Forbruket er ikke tilgjengelig akkurat nå'
const QUESTION = 'Kjøpe 5 GB ekstra data?'
const BOUGHT = '5 GB ekstra data er lagt til'

const mainHeading = (page: Page) => page.getByRole('heading', { name: 'Dataforbruk', level: 1, exact: true })
const buyButton = (page: Page) => page.getByRole('button', { name: 'Kjøp ekstra data', exact: true })
const cancelAnswer = (page: Page) => confirmation(page, QUESTION).getByRole('button', { name: 'Avbryt', exact: true })
const buyAnswer = (page: Page) => confirmation(page, QUESTION).getByRole('button', { name: 'Kjøp', exact: true })

/** The usage is on the page as text, and one bar gives it to a screen reader as the same text. */
async function expectUsage(page: Page, usage: string): Promise<void> {
  await expectText(page, usage)
  await expectGaugeTexts(page, [usage])
}

/** Presses the button that buys extra data, with the pointer or with the keyboard, and waits for the question it asks. */
async function ask(page: Page, how: 'pointer' | 'keyboard'): Promise<void> {
  await expect(confirmation(page, QUESTION)).toHaveCount(0)
  if (how === 'pointer') await buyButton(page).click()
  else await press(buyButton(page))
  await expectSeen(confirmation(page, QUESTION))
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Dataforbruk".',
    async run(page) {
      await expectSeen(mainHeading(page))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'usage-default',
    scenario: 'default',
    description: 'With 41 % used, the usage is "4,1 GB av 10 GB", as text and as a bar that a screen reader reads out with that text.',
    async run(page) {
      await expectUsage(page, '4,1 GB av 10 GB')
    },
  },
  {
    id: 'usage-warning',
    scenario: 'warning',
    description: 'With 86 % used, the usage is "8,6 GB av 10 GB", as text and as a bar that a screen reader reads out with that text.',
    async run(page) {
      await expectUsage(page, '8,6 GB av 10 GB')
    },
  },
  {
    id: 'usage-full',
    scenario: 'full',
    description: 'With everything used, the usage is "10 GB av 10 GB", as text and as a bar that a screen reader reads out with that text.',
    async run(page) {
      await expectUsage(page, '10 GB av 10 GB')
    },
  },
  {
    id: 'no-message-below-80',
    scenario: 'default',
    description: 'With 41 % used, there is no warning and no message that the data is used up.',
    async run(page) {
      await expectSeen(mainHeading(page))
      await expectAbsent(page, WARNING)
      await expectAbsent(page, USED_UP)
    },
  },
  {
    id: 'warning-at-80',
    scenario: 'threshold',
    description: 'With exactly 80 % used, the usage is "8 GB av 10 GB" and the warning "Du har snart brukt opp dataen" is shown: the warning is for 80 % or more.',
    async run(page) {
      await expectUsage(page, '8 GB av 10 GB')
      await expectText(page, WARNING)
      await expectAbsent(page, USED_UP)
    },
  },
  {
    id: 'warning-from-80',
    scenario: 'warning',
    description: 'With 86 % used, the warning "Du har snart brukt opp dataen" is shown, and not the message that the data is used up.',
    async run(page) {
      await expectText(page, WARNING)
      await expectText(page, 'Når all dataen er brukt, settes hastigheten ned resten av måneden')
      await expectAbsent(page, USED_UP)
    },
  },
  {
    id: 'used-up-at-100',
    scenario: 'full',
    description: 'With everything used, the message "Dataen er brukt opp" is shown in place of the warning.',
    async run(page) {
      await expectText(page, USED_UP)
      await expectText(page, 'Kjøp ekstra data for å få full hastighet igjen')
      await expectAbsent(page, WARNING)
    },
  },
  {
    id: 'unknown',
    scenario: 'unknown',
    description: 'When the usage is not available the page says so, and shows no usage: no amount as text and no bar with a value.',
    async run(page) {
      await expectText(page, NOT_AVAILABLE)
      await expectNoText(page, 'GB av')
      // A meter always gives a value. A progress bar gives one when it says how far it has come.
      await expect(page.getByRole('meter')).toHaveCount(0)
      await expect.poll(() => gauge(page).evaluateAll((bars) => bars.filter((bar) => bar.hasAttribute('aria-valuenow') || bar.hasAttribute('value')).length)).toBe(0)
      await expectAbsent(page, WARNING)
      await expectAbsent(page, USED_UP)
    },
  },
  {
    id: 'buy-asks-first',
    scenario: 'default',
    description:
      'Clicking "Kjøp ekstra data" buys nothing at once: it asks "Kjøpe 5 GB ekstra data?" over the page, says that it costs 99 kr, and offers "Avbryt" and "Kjøp". Keyboard focus is in the question, and the page behind it cannot be used until it is answered.',
    async run(page) {
      const behind = await controlsOf(page, buyButton(page))
      await ask(page, 'pointer')
      await expectAnsweredFirst(confirmation(page, QUESTION), behind)
      await expectText(confirmation(page, QUESTION), 'Det koster 99 kr')
      await expectSeen(cancelAnswer(page))
      await expectSeen(buyAnswer(page))
      await expectNotAnnounced(page, BOUGHT)
    },
  },
  {
    id: 'buy-cancel',
    scenario: 'default',
    description: 'With the keyboard alone: Enter on "Kjøp ekstra data" asks, and Enter on "Avbryt" takes the question away, buys nothing, and puts keyboard focus back on "Kjøp ekstra data".',
    async run(page) {
      await ask(page, 'keyboard')
      await press(cancelAnswer(page))
      await expect(confirmation(page, QUESTION)).toBeHidden()
      await expect(buyButton(page)).toBeFocused()
      await expectNotAnnounced(page, BOUGHT)
    },
  },
  {
    id: 'buy-confirm',
    scenario: 'default',
    description: 'Answering "Kjøp" with the keyboard, with Enter, takes the question away, and "5 GB ekstra data er lagt til" is announced.',
    async run(page) {
      await ask(page, 'pointer')
      await press(buyAnswer(page))
      await expectAnnounced(page, BOUGHT)
      await expect(confirmation(page, QUESTION)).toBeHidden()
    },
  },
]
