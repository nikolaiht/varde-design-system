import { expect, expectGaugeTexts, expectSeen, expectText, gauge, press, says, textsUnder } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Page } from '@playwright/test'

export const scenarios: Scenario[] = [
  { id: 'default', description: 'The customer has three subscriptions: one active, one blocked and one that is being cancelled.' },
  { id: 'empty', description: 'The customer has no subscription.' },
]

/** The three subscriptions of `default`, as the screen is to show them. */
const SUBSCRIPTIONS = [
  { id: 'abo-1', name: 'Varde 10 GB', number: '412 34 567', usage: '3,2 GB av 10 GB', price: '349 kr/md.', status: 'Aktiv' },
  { id: 'abo-2', name: 'Varde 5 GB', number: '928 11 406', usage: '0,8 GB av 5 GB', price: '249 kr/md.', status: 'Sperret' },
  { id: 'abo-3', name: 'Varde 20 GB', number: '475 60 139', usage: '12 GB av 20 GB', price: '449 kr/md.', status: 'Under oppsigelse' },
]
const [FIRST] = SUBSCRIPTIONS as [(typeof SUBSCRIPTIONS)[number], ...(typeof SUBSCRIPTIONS)[number][]]

const mainHeading = (page: Page) => page.getByRole('heading', { name: 'Dine abonnementer', level: 1, exact: true })
const subscriptionHeading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const detailsLink = (page: Page, name: string) => page.getByRole('link', { name: `Se detaljer for ${name}`, exact: true })
const orderLink = (page: Page) => page.getByRole('link', { name: 'Bestill abonnement', exact: true })

/**
 * Waits until the part of the page about each subscription says what `said` gives for it. The
 * part of a subscription is what stands from its heading to the heading of the next one, so a
 * line before the headings that names the subscriptions is the part of none of them.
 */
async function expectUnderEachHeading(page: Page, said: (subscription: (typeof SUBSCRIPTIONS)[number]) => string): Promise<void> {
  const headings = SUBSCRIPTIONS.map(({ name }) => subscriptionHeading(page, name))
  await expect
    .poll(async () => {
      const parts = await textsUnder(page, headings)
      return SUBSCRIPTIONS.filter((subscription, index) => !says(parts[index]!, said(subscription))).map((subscription) => `nothing under the heading "${subscription.name}" says "${said(subscription)}"`)
    }, 'what belongs to a subscription stands under its heading, before the heading of the next')
    .toEqual([])
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Dine abonnementer".',
    async run(page) {
      await expectSeen(mainHeading(page))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'subscription-headings',
    scenario: 'default',
    description: 'Each of the three subscriptions has a heading of its own, which is its name.',
    async run(page) {
      for (const { name } of SUBSCRIPTIONS) await expectSeen(subscriptionHeading(page, name))
    },
  },
  {
    id: 'number',
    scenario: 'default',
    description: 'The mobile number of each subscription stands under the heading of that subscription.',
    async run(page) {
      await expectUnderEachHeading(page, ({ number }) => number)
    },
  },
  {
    id: 'usage-text',
    scenario: 'default',
    description: 'The data each subscription has used can be read as text under its heading, written the Norwegian way: "3,2 GB av 10 GB".',
    async run(page) {
      await expectUnderEachHeading(page, ({ usage }) => usage)
    },
  },
  {
    id: 'usage-measure',
    scenario: 'default',
    description: 'The usage of each subscription is also a bar that a screen reader reads out with the same text, such as "3,2 GB av 10 GB".',
    async run(page) {
      await expectGaugeTexts(page, SUBSCRIPTIONS.map(({ usage }) => usage))
    },
  },
  {
    id: 'price',
    scenario: 'default',
    description: 'The price per month of each subscription stands under its heading, as "349 kr/md.".',
    async run(page) {
      await expectUnderEachHeading(page, ({ price }) => price)
    },
  },
  {
    id: 'status',
    scenario: 'default',
    description: 'The status of each subscription stands under its heading in words: "Aktiv", "Sperret" or "Under oppsigelse".',
    async run(page) {
      await expectUnderEachHeading(page, ({ status }) => status)
    },
  },
  {
    id: 'details-links',
    scenario: 'default',
    description: 'Each subscription has a link that names it, "Se detaljer for Varde 10 GB", and leads to the page of that subscription. Followed with the keyboard, it goes there.',
    async run(page) {
      for (const { id, name } of SUBSCRIPTIONS) await expect(detailsLink(page, name)).toHaveAttribute('href', new RegExp(`/abonnement/${id}/?$`))
      await press(detailsLink(page, FIRST.name))
      await expect(page).toHaveURL(new RegExp(`/abonnement/${FIRST.id}/?$`))
    },
  },
  {
    id: 'empty-message',
    scenario: 'empty',
    description: 'A customer with no subscription is told so, and is shown no subscription and no usage.',
    async run(page) {
      await expectSeen(mainHeading(page))
      await expectText(page, 'Du har ingen abonnementer ennå')
      await expect(page.getByRole('heading')).toHaveCount(1)
      await expect(gauge(page)).toHaveCount(0)
    },
  },
  {
    id: 'empty-order-link',
    scenario: 'empty',
    description: 'A customer with no subscription has a link, "Bestill abonnement", that leads to ordering one. Clicked, it goes there.',
    async run(page) {
      await expect(orderLink(page)).toHaveAttribute('href', /\/bestill\/?$/)
      await orderLink(page).click()
      await expect(page).toHaveURL(/\/bestill\/?$/)
    },
  },
]
