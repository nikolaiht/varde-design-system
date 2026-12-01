import { choice, confirmation, controlsOf, expect, expectAbsent, expectAnnounced, expectAnsweredFirst, expectReadOutWithChoice, expectSeen, expectText, expectTextTimes, holdsFocus, press, pressSpace } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Locator, Page } from '@playwright/test'

export const scenarios: Scenario[] = [
  { id: 'default', description: 'The cancellation goes well.' },
  { id: 'save-error', description: 'The cancellation fails, with a message.' },
]

const REASONS = ['Det er for dyrt', 'Dekningen er for dårlig', 'Jeg bytter til en annen operatør', 'Jeg trenger det ikke lenger']
const A_REASON = 'Dekningen er for dårlig'
/** The question above the reasons, as it stands: with the mark that says it has to be answered. */
const QUESTION = 'Hvorfor vil du si opp? (må velges)'
const NO_REASON = 'Velg en grunn'
const CONFIRM = 'Si opp abonnementet?'
const DONE = 'Abonnementet er sagt opp'
const NOT_DONE = 'Vi fikk ikke sagt opp abonnementet. Prøv igjen om litt.'

const reasons = (page: Page) => choice(page, QUESTION)
// A reason is looked for on the whole page: that the reasons are one named group is a check of its own.
const reason = (page: Page | Locator, name: string) => page.getByRole('radio', { name, exact: true })
const continueButton = (page: Page) => page.getByRole('button', { name: 'Gå videre', exact: true })
const keepAnswer = (page: Page) => confirmation(page, CONFIRM).getByRole('button', { name: 'Behold abonnementet', exact: true })
const cancelAnswer = (page: Page) => confirmation(page, CONFIRM).getByRole('button', { name: 'Si opp abonnementet', exact: true })
const receipt = (page: Page) => page.getByRole('heading', { name: DONE, exact: true })

/** Chooses a reason and goes on, with the pointer or with the keyboard, and waits for the question that asks. */
async function ask(page: Page, how: 'pointer' | 'keyboard'): Promise<void> {
  await expect(confirmation(page, CONFIRM)).toHaveCount(0)
  if (how === 'pointer') {
    await reason(page, A_REASON).check()
    await continueButton(page).click()
  } else {
    await pressSpace(reason(page, A_REASON))
    await expect(reason(page, A_REASON)).toBeChecked()
    await press(continueButton(page))
  }
  await expectSeen(confirmation(page, CONFIRM))
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Si opp abonnement".',
    async run(page) {
      await expectSeen(page.getByRole('heading', { name: 'Si opp abonnement', level: 1, exact: true }))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'warning',
    scenario: 'default',
    description: 'From the start the page warns of what the customer loses, "Du mister mobilnummeret 412 34 567", and says that the subscription ends 31. desember 2026.',
    async run(page) {
      await expectText(page, 'Du mister mobilnummeret 412 34 567')
      await expectText(page, 'Abonnementet avsluttes 31. desember 2026.')
      await expectText(page, 'nummeret kan ikke hentes tilbake')
      await expect(receipt(page)).toHaveCount(0)
    },
  },
  {
    id: 'reason-group',
    scenario: 'default',
    description: 'The four reasons are one group of options named by the question, "Hvorfor vil du si opp? (må velges)", and none is chosen from the start.',
    async run(page) {
      await expectSeen(reasons(page))
      for (const name of REASONS) await expectSeen(reason(reasons(page), name))
      await expect(reasons(page).getByRole('radio')).toHaveCount(4)
      await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
    },
  },
  {
    id: 'reason-required',
    scenario: 'default',
    description: 'The question says that it has to be answered, and says it once: "(må velges)" stands one time in what the customer sees of the group.',
    async run(page) {
      await expectSeen(reasons(page))
      await expectTextTimes(reasons(page), '(må velges)', 1)
    },
  },
  {
    id: 'no-reason',
    scenario: 'default',
    description: 'Enter on "Gå videre" with no reason chosen gives "Velg en grunn" as an error that is read out with the group, moves focus into the group, and asks nothing.',
    async run(page) {
      await expectSeen(reasons(page))
      await expectAbsent(page, NO_REASON)
      await press(continueButton(page))
      await expectText(page, NO_REASON)
      await expectReadOutWithChoice(reasons(page), NO_REASON)
      await expect.poll(() => holdsFocus(reasons(page)), 'keyboard focus is in the group').toBe(true)
      await expect(confirmation(page, CONFIRM)).toHaveCount(0)
    },
  },
  {
    id: 'error-goes-away',
    scenario: 'default',
    description: 'When a reason is chosen after the error, the error is gone.',
    async run(page) {
      await continueButton(page).click()
      await expectText(page, NO_REASON)
      await reason(page, A_REASON).check()
      await expectAbsent(page, NO_REASON)
      await expectReadOutWithChoice(reasons(page), NO_REASON, false)
    },
  },
  {
    id: 'confirm-asks',
    scenario: 'default',
    description:
      'With a reason chosen, "Gå videre" cancels nothing at once: it asks "Si opp abonnementet?" over the page, says when the subscription ends and that it cannot be undone, and offers "Behold abonnementet" and "Si opp abonnementet". Keyboard focus is in the question, and the page behind it cannot be used until it is answered.',
    async run(page) {
      const behind = await controlsOf(page, continueButton(page))
      await ask(page, 'pointer')
      await expectAnsweredFirst(confirmation(page, CONFIRM), behind)
      await expectText(confirmation(page, CONFIRM), 'Abonnementet avsluttes 31. desember 2026')
      await expectText(confirmation(page, CONFIRM), 'Det kan ikke angres etter den datoen.')
      await expectSeen(keepAnswer(page))
      await expectSeen(cancelAnswer(page))
      await expect(receipt(page)).toHaveCount(0)
    },
  },
  {
    id: 'confirm-focus',
    scenario: 'default',
    description: 'When the question appears, keyboard focus is on "Behold abonnementet", the answer that changes nothing.',
    async run(page) {
      await ask(page, 'pointer')
      await expect(keepAnswer(page)).toBeFocused()
    },
  },
  {
    id: 'keep',
    scenario: 'default',
    description: 'With the keyboard alone: choosing a reason, Enter on "Gå videre" and Enter on "Behold abonnementet" takes the question away and cancels nothing: the reason is still chosen, and keyboard focus is back on "Gå videre".',
    async run(page) {
      await ask(page, 'keyboard')
      await press(keepAnswer(page))
      await expect(confirmation(page, CONFIRM)).toBeHidden()
      await expect(reason(page, A_REASON)).toBeChecked()
      await expect(continueButton(page)).toBeFocused()
      await expect(receipt(page)).toHaveCount(0)
    },
  },
  {
    id: 'cancel',
    scenario: 'default',
    description: 'Answering "Si opp abonnementet" puts a receipt in place of the form: the heading "Abonnementet er sagt opp", with "Varde 10 GB avsluttes 31. desember 2026." under it.',
    async run(page) {
      await ask(page, 'pointer')
      await cancelAnswer(page).click()
      await expectSeen(receipt(page))
      await expect(confirmation(page, CONFIRM)).toBeHidden()
      await expectText(page, 'Varde 10 GB avsluttes 31. desember 2026.')
      await expect(reasons(page)).toHaveCount(0)
      await expect(continueButton(page)).toHaveCount(0)
    },
  },
  {
    id: 'cancel-is-told',
    scenario: 'default',
    description: 'A screen reader user does not have to look for the receipt, also when the subscription is cancelled with the keyboard: keyboard focus is moved to its heading, or the receipt is announced.',
    async run(page) {
      await ask(page, 'keyboard')
      await press(cancelAnswer(page))
      await expectSeen(receipt(page))
      await expectAnnounced(page, DONE)
    },
  },
  {
    id: 'save-error',
    scenario: 'save-error',
    description: 'When the cancellation fails, "Vi fikk ikke sagt opp abonnementet. Prøv igjen om litt." is announced, there is no receipt, and the form is as it was, with the reason still chosen.',
    async run(page) {
      await ask(page, 'pointer')
      await cancelAnswer(page).click()
      await expectAnnounced(page, NOT_DONE)
      await expect(confirmation(page, CONFIRM)).toBeHidden()
      await expect(receipt(page)).toHaveCount(0)
      await expect(reason(page, A_REASON)).toBeChecked()
      await expectSeen(continueButton(page))
    },
  },
]
