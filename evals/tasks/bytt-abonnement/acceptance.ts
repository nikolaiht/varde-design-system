import { choice, confirmation, controlsOf, expect, expectAbsent, expectAnnounced, expectAnsweredFirst, expectNoText, expectNotAnnounced, expectReadOutWith, expectReadOutWithChoice, expectSeen, expectText, holdsFocus, press, pressSpace } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Locator, Page } from '@playwright/test'

export const scenarios: Scenario[] = [{ id: 'default', description: 'The customer has Varde 10 GB and can change to three other plans.' }]

/** The plans of the data, with what is said of each: its data and its price. */
const PLANS = [
  { name: 'Varde 5 GB', data: '5 GB data', price: '249 kr/md.' },
  { name: 'Varde 10 GB', data: '10 GB data', price: '349 kr/md.' },
  { name: 'Varde 15 GB', data: '15 GB data', price: '399 kr/md.' },
  { name: 'Varde 30 GB', data: '30 GB data', price: '499 kr/md.' },
]
const CURRENT = 'Varde 10 GB'
const QUESTION = 'Hvilket abonnement vil du bytte til?'
const NOTHING_CHOSEN = 'Velg et abonnement'
const CONFIRM_15 = 'Bytte til Varde 15 GB?'
const CHANGED_TO_15 = 'Du har byttet til Varde 15 GB.'

const plans = (page: Page) => choice(page, QUESTION)
// A plan is found by a name that begins as the data gives it, so one that also says its data and
// its price in its name is the same plan. It is looked for on the whole page: that the plans are
// one named group is a check of its own.
const plan = (page: Page | Locator, name: string) => page.getByRole('radio', { name })
const continueButton = (page: Page) => page.getByRole('button', { name: 'Fortsett', exact: true })
const answer = (page: Page, question: string, name: string) => confirmation(page, question).getByRole('button', { name, exact: true })

/** Chooses Varde 15 GB and goes on, with the pointer or with the keyboard, and waits for the question that asks. */
async function askFor15(page: Page, how: 'pointer' | 'keyboard'): Promise<void> {
  await expect(confirmation(page, CONFIRM_15)).toHaveCount(0)
  if (how === 'pointer') {
    await plan(page, 'Varde 15 GB').check()
    await continueButton(page).click()
  } else {
    await pressSpace(plan(page, 'Varde 15 GB'))
    await expect(plan(page, 'Varde 15 GB')).toBeChecked()
    await press(continueButton(page))
  }
  await expectSeen(confirmation(page, CONFIRM_15))
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Bytt abonnement".',
    async run(page) {
      await expectSeen(page.getByRole('heading', { name: 'Bytt abonnement', level: 1, exact: true }))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'plans-group',
    scenario: 'default',
    description: 'The four plans, the one the customer has among them, are one group of options named "Hvilket abonnement vil du bytte til?", each named for its plan, and none is chosen from the start.',
    async run(page) {
      await expectSeen(plans(page))
      for (const { name } of PLANS) await expectSeen(plan(plans(page), name))
      await expect(plans(page).getByRole('radio')).toHaveCount(4)
      await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
    },
  },
  {
    id: 'plan-details',
    scenario: 'default',
    description: 'Each plan is read out with its data and its price, such as "15 GB data, 399 kr/md.".',
    async run(page) {
      for (const { name, data, price } of PLANS) {
        await expectSeen(plan(page, name))
        await expectReadOutWith(plan(page, name), data)
        await expectReadOutWith(plan(page, name), price)
      }
    },
  },
  {
    id: 'current-plan',
    scenario: 'default',
    description: 'The plan the customer has, "Varde 10 GB", is one of the options but cannot be chosen, and is read out with why: "Dette er abonnementet du har i dag.". The other three can be chosen.',
    async run(page) {
      await expect(plan(page, CURRENT)).toBeDisabled()
      await expect(plan(page, CURRENT)).not.toBeChecked()
      await expectReadOutWith(plan(page, CURRENT), 'Dette er abonnementet du har i dag')
      for (const { name } of PLANS.filter((other) => other.name !== CURRENT)) await expect(plan(page, name)).toBeEnabled()
    },
  },
  {
    id: 'nothing-chosen',
    scenario: 'default',
    description: 'Enter on "Fortsett" with no plan chosen gives "Velg et abonnement" as an error that is read out with the group, moves focus into the group, and asks nothing.',
    async run(page) {
      await expectSeen(plans(page))
      await expectAbsent(page, NOTHING_CHOSEN)
      await press(continueButton(page))
      await expectText(page, NOTHING_CHOSEN)
      await expectReadOutWithChoice(plans(page), NOTHING_CHOSEN)
      await expect.poll(() => holdsFocus(plans(page)), 'keyboard focus is in the group').toBe(true)
      await expect(page.getByRole('button', { name: 'Bytt', exact: true })).toHaveCount(0)
    },
  },
  {
    id: 'error-goes-away',
    scenario: 'default',
    description: 'When a plan is chosen after the error, the error is gone.',
    async run(page) {
      await continueButton(page).click()
      await expectText(page, NOTHING_CHOSEN)
      await plan(page, 'Varde 15 GB').check()
      await expectAbsent(page, NOTHING_CHOSEN)
      await expectReadOutWithChoice(plans(page), NOTHING_CHOSEN, false)
    },
  },
  {
    id: 'price-change',
    scenario: 'default',
    description: 'Nothing is said of a change in price before a plan is chosen. Choosing "Varde 15 GB" shows "Du betaler 50 kr mer per måned.".',
    async run(page) {
      await expectSeen(plan(page, 'Varde 15 GB'))
      await expectNoText(page, 'Du betaler [forskjellen] kr mer per måned.')
      await expectNoText(page, 'Du betaler [forskjellen] kr mindre per måned.')
      await plan(page, 'Varde 15 GB').check()
      await expectText(page, 'Du betaler 50 kr mer per måned.')
    },
  },
  {
    id: 'price-change-follows',
    scenario: 'default',
    description: 'Choosing "Varde 5 GB" with the keyboard shows "Du betaler 100 kr mindre per måned.", and choosing "Varde 30 GB" after it shows "Du betaler 150 kr mer per måned." in its place.',
    async run(page) {
      await pressSpace(plan(page, 'Varde 5 GB'))
      await expectText(page, 'Du betaler 100 kr mindre per måned.')
      await plan(page, 'Varde 30 GB').check()
      await expectText(page, 'Du betaler 150 kr mer per måned.')
      await expectAbsent(page, 'mindre per måned')
    },
  },
  {
    id: 'confirm-asks',
    scenario: 'default',
    description:
      'With "Varde 15 GB" chosen, "Fortsett" changes nothing at once: it asks "Bytte til Varde 15 GB?" over the page, says what the plan costs and from when the change applies, and offers "Avbryt" and "Bytt". Keyboard focus is in the question, and the page behind it cannot be used until it is answered.',
    async run(page) {
      const behind = await controlsOf(page, continueButton(page))
      await askFor15(page, 'pointer')
      await expectAnsweredFirst(confirmation(page, CONFIRM_15), behind)
      await expectText(confirmation(page, CONFIRM_15), 'Varde 15 GB koster 399 kr/md.')
      await expectText(confirmation(page, CONFIRM_15), 'Byttet gjelder fra 1. januar.')
      await expectSeen(answer(page, CONFIRM_15, 'Avbryt'))
      await expectSeen(answer(page, CONFIRM_15, 'Bytt'))
      await expectNotAnnounced(page, CHANGED_TO_15)
    },
  },
  {
    id: 'confirm-names-the-plan',
    scenario: 'default',
    description: 'The question names the plan that was chosen: with "Varde 30 GB" it asks "Bytte til Varde 30 GB?" and says that it costs 499 kr/md.',
    async run(page) {
      await plan(page, 'Varde 30 GB').check()
      await continueButton(page).click()
      await expectSeen(confirmation(page, 'Bytte til Varde 30 GB?'))
      await expectText(confirmation(page, 'Bytte til Varde 30 GB?'), 'Varde 30 GB koster 499 kr/md.')
    },
  },
  {
    id: 'confirm-cancel',
    scenario: 'default',
    description: 'With the keyboard alone: choosing "Varde 15 GB", Enter on "Fortsett" and Enter on "Avbryt" takes the question away and changes nothing: "Varde 15 GB" is still chosen, and keyboard focus is back on "Fortsett".',
    async run(page) {
      await askFor15(page, 'keyboard')
      await press(answer(page, CONFIRM_15, 'Avbryt'))
      await expect(confirmation(page, CONFIRM_15)).toBeHidden()
      await expect(plan(page, 'Varde 15 GB')).toBeChecked()
      await expect(continueButton(page)).toBeFocused()
      await expectNotAnnounced(page, CHANGED_TO_15)
    },
  },
  {
    id: 'confirm-change',
    scenario: 'default',
    description: 'Answering "Bytt" with the keyboard, with Enter, takes the question away, and "Du har byttet til Varde 15 GB." is announced.',
    async run(page) {
      await askFor15(page, 'pointer')
      await press(answer(page, CONFIRM_15, 'Bytt'))
      await expectAnnounced(page, CHANGED_TO_15)
      await expect(confirmation(page, CONFIRM_15)).toBeHidden()
    },
  },
]
