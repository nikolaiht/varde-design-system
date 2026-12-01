import { confirmation, controlsOf, expect, expectAbsent, expectAnnounced, expectAnsweredFirst, expectNotAnnounced, expectOn, expectReadOutWith, expectSeen, expectText, press, pressSpace, toggle } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Page } from '@playwright/test'

export const scenarios: Scenario[] = [
  { id: 'default', description: 'Four services, one of which costs money. Changes go well.' },
  { id: 'save-error', description: 'The same services. Every change fails, with a message.' },
]

/** The services of the data, in order, with what is said of each: its price, and whether it is on. */
const SERVICES = [
  { name: 'Mobilsvar', price: 'Inkludert', on: true },
  { name: 'Tapt anrop på SMS', price: 'Inkludert', on: false },
  { name: 'Sperre for betalingsnumre', price: 'Inkludert', on: true },
  { name: 'Skylagring 100 GB', price: '49 kr/md.', on: false },
]
/** A service the subscription includes that is on, one that is off, and the one that costs money, which is off. */
const FREE_AND_ON = 'Mobilsvar'
const FREE_AND_OFF = 'Tapt anrop på SMS'
const PAID = 'Skylagring 100 GB'
const QUESTION = 'Slå på Skylagring 100 GB?'
const NOT_SAVED = 'Vi fikk ikke lagret endringen. Prøv igjen om litt.'
/** What every message of a change that went well says. */
const A_CHANGE = 'er slått'
const turnedOn = (name: string) => `${name} er slått på.`
const turnedOff = (name: string) => `${name} er slått av.`

// A service is found by a name that begins as the data gives it, as anything that is turned on
// and off, so one that also says its price in its name is the same service.
const service = (page: Page, name: string) => toggle(page, name, { exact: false })
// The answers are looked for on the whole page: that the question is asked over the page, and
// named, is a check of its own.
const turnOnAnswer = (page: Page) => page.getByRole('button', { name: 'Slå på', exact: true })
const cancelAnswer = (page: Page) => page.getByRole('button', { name: 'Avbryt', exact: true })

/** Tries to turn the paid service on, with the pointer or with the keyboard, and waits for the answer that turns it on. */
async function ask(page: Page, how: 'pointer' | 'keyboard' = 'pointer'): Promise<void> {
  await expectOn(service(page, PAID), false)
  await expect(turnOnAnswer(page)).toHaveCount(0)
  if (how === 'pointer') await service(page, PAID).click()
  else await pressSpace(service(page, PAID))
  await expectSeen(turnOnAnswer(page))
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Tilleggstjenester".',
    async run(page) {
      await expectSeen(page.getByRole('heading', { name: 'Tilleggstjenester', level: 1, exact: true }))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'services',
    scenario: 'default',
    description: 'Each of the four services can be turned on and off by its name, and is on or off as the customer has it: "Mobilsvar" and "Sperre for betalingsnumre" on, "Tapt anrop på SMS" and "Skylagring 100 GB" off.',
    async run(page) {
      for (const { name, on } of SERVICES) await expectOn(service(page, name), on)
      await expect(toggle(page)).toHaveCount(SERVICES.length)
    },
  },
  {
    id: 'prices',
    scenario: 'default',
    description: 'Each service is read out with what it costs: "Inkludert" for the three the subscription includes, and "49 kr/md." for "Skylagring 100 GB".',
    async run(page) {
      for (const { name, price } of SERVICES) {
        await expectSeen(service(page, name))
        await expectReadOutWith(service(page, name), price)
      }
      // The price of the one is not said of the others.
      await expectReadOutWith(service(page, FREE_AND_ON), 'kr/md.', false)
      await expectReadOutWith(service(page, PAID), 'Inkludert', false)
    },
  },
  {
    id: 'free-on',
    scenario: 'default',
    description: 'Turning on a service the subscription includes, with the keyboard, takes effect at once, with no question asked, and "Tapt anrop på SMS er slått på." is announced. Nothing is announced before.',
    async run(page) {
      await expectOn(service(page, FREE_AND_OFF), false)
      await expectNotAnnounced(page, A_CHANGE)
      await pressSpace(service(page, FREE_AND_OFF))
      await expectOn(service(page, FREE_AND_OFF))
      await expectAnnounced(page, turnedOn(FREE_AND_OFF))
      await expect(turnOnAnswer(page)).toHaveCount(0)
    },
  },
  {
    id: 'free-off',
    scenario: 'default',
    description: 'Turning off a service takes effect at once, and "Mobilsvar er slått av." is announced. The other services are as they were.',
    async run(page) {
      await expectOn(service(page, FREE_AND_ON))
      await service(page, FREE_AND_ON).click()
      await expectOn(service(page, FREE_AND_ON), false)
      await expectAnnounced(page, turnedOff(FREE_AND_ON))
      for (const { name, on } of SERVICES.filter((other) => other.name !== FREE_AND_ON)) await expectOn(service(page, name), on)
    },
  },
  {
    id: 'latest-message-only',
    scenario: 'default',
    description: 'Only the latest change is told of: after "Mobilsvar" is turned off and "Tapt anrop på SMS" on, the message about "Mobilsvar" is gone.',
    async run(page) {
      await service(page, FREE_AND_ON).click()
      await expectAnnounced(page, turnedOff(FREE_AND_ON))
      await service(page, FREE_AND_OFF).click()
      await expectAnnounced(page, turnedOn(FREE_AND_OFF))
      await expectAbsent(page, turnedOff(FREE_AND_ON))
    },
  },
  {
    id: 'paid-asks',
    scenario: 'default',
    description:
      'Turning on the service that costs money changes nothing at once: it asks "Slå på Skylagring 100 GB?" over the page, says that it costs 49 kr/md. and when the amount comes, and offers "Avbryt" and "Slå på". Keyboard focus is in the question, and the page behind it cannot be used until it is answered.',
    async run(page) {
      await expect(confirmation(page, QUESTION)).toHaveCount(0)
      const behind = await controlsOf(page, service(page, PAID))
      await service(page, PAID).click()
      const asked = confirmation(page, QUESTION)
      await expectSeen(asked)
      await expectAnsweredFirst(asked, behind)
      await expectText(asked, 'Skylagring 100 GB koster 49 kr/md.')
      await expectText(asked, 'Beløpet kommer på fakturaen fra og med neste måned.')
      await expectSeen(asked.getByRole('button', { name: 'Avbryt', exact: true }))
      await expectSeen(asked.getByRole('button', { name: 'Slå på', exact: true }))
      await expectNotAnnounced(page, A_CHANGE)
    },
  },
  {
    id: 'paid-cancel',
    scenario: 'default',
    description: 'With the keyboard alone: Space on "Skylagring 100 GB" asks, and Enter on "Avbryt" takes the question away and changes nothing: the service is still off, nothing is announced, and keyboard focus is back on the service.',
    async run(page) {
      await ask(page, 'keyboard')
      await press(cancelAnswer(page))
      await expect(turnOnAnswer(page)).toBeHidden()
      await expectOn(service(page, PAID), false)
      await expect(service(page, PAID)).toBeFocused()
      await expectNotAnnounced(page, A_CHANGE)
    },
  },
  {
    id: 'paid-confirm',
    scenario: 'default',
    description: 'Answering "Slå på" takes the question away and turns the service on, and "Skylagring 100 GB er slått på." is announced.',
    async run(page) {
      await ask(page)
      await turnOnAnswer(page).click()
      await expect(turnOnAnswer(page)).toBeHidden()
      await expectOn(service(page, PAID))
      await expectAnnounced(page, turnedOn(PAID))
    },
  },
  {
    id: 'paid-off-at-once',
    scenario: 'default',
    description: 'With the keyboard alone, the service that costs money is turned on, and turning it off again asks nothing: it is off at once, and "Skylagring 100 GB er slått av." is announced.',
    async run(page) {
      await ask(page, 'keyboard')
      await press(turnOnAnswer(page))
      await expectOn(service(page, PAID))
      await pressSpace(service(page, PAID))
      await expectOn(service(page, PAID), false)
      await expectAnnounced(page, turnedOff(PAID))
      await expect(turnOnAnswer(page)).toHaveCount(0)
    },
  },
  {
    id: 'save-error-free',
    scenario: 'save-error',
    description: 'When a change fails, "Vi fikk ikke lagret endringen. Prøv igjen om litt." is announced, nothing is said to be turned on or off, and the service is as it was: "Tapt anrop på SMS" off, and "Mobilsvar" on.',
    async run(page) {
      await expectOn(service(page, FREE_AND_OFF), false)
      await service(page, FREE_AND_OFF).click()
      await expectAnnounced(page, NOT_SAVED)
      await expectOn(service(page, FREE_AND_OFF), false)
      await service(page, FREE_AND_ON).click()
      await expectAnnounced(page, NOT_SAVED)
      await expectOn(service(page, FREE_AND_ON))
      await expectNotAnnounced(page, A_CHANGE)
    },
  },
  {
    id: 'save-error-paid',
    scenario: 'save-error',
    description: 'When turning on the service that costs money fails after "Slå på", the failure is announced, the question is gone, and "Skylagring 100 GB" is still off.',
    async run(page) {
      await ask(page)
      await turnOnAnswer(page).click()
      await expectAnnounced(page, NOT_SAVED)
      await expect(turnOnAnswer(page)).toBeHidden()
      await expectOn(service(page, PAID), false)
      await expectNotAnnounced(page, A_CHANGE)
    },
  },
]
