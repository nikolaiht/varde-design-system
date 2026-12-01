import { confirmation, controlsOf, expect, expectAbsent, expectAnnounced, expectAnsweredFirst, expectListed, expectNoText, expectNotAnnounced, expectSeen, expectText, focusIsOn, holdsFocus, listed, press, says } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'
import type { Page } from '@playwright/test'

export const scenarios: Scenario[] = [
  { id: 'default', description: 'Four invoices: one unpaid, two overdue and one paid.' },
  { id: 'none-overdue', description: 'Three invoices: one unpaid and two paid. None is overdue.' },
  { id: 'empty', description: 'The customer has no invoice yet.' },
]

type Status = 'Betalt' | 'Ubetalt' | 'Forfalt'
interface Invoice {
  number: string
  amount: string
  dueDate: string
  status: Status
}

/** The invoices of the scenario `default`, in order, with the status as the page words it. */
const INVOICES: Invoice[] = [
  { number: '10482317', amount: '449 kr', dueDate: '15. desember 2026', status: 'Ubetalt' },
  { number: '10467140', amount: '1 249,50 kr', dueDate: '15. november 2026', status: 'Forfalt' },
  { number: '10451962', amount: '498 kr', dueDate: '15. oktober 2026', status: 'Forfalt' },
  { number: '10436285', amount: '512,75 kr', dueDate: '15. september 2026', status: 'Betalt' },
]
/** The same invoices where none is overdue: the three newest, the two older of them paid. */
const NONE_OVERDUE: Invoice[] = INVOICES.slice(0, 3).map((invoice) => (invoice.status === 'Forfalt' ? { ...invoice, status: 'Betalt' } : invoice))
/** The two overdue invoices of `default`: the checks pay the first, and then the second. */
const [, OVERDUE, OTHER_OVERDUE] = INVOICES as [Invoice, Invoice, Invoice, Invoice]
/** Every invoice number of the data: what tells an item or a row of an invoice from any other. */
const NUMBERS = INVOICES.map(({ number }) => number)
/** The three words for a status. An invoice says one of them. */
const STATUS_WORDS: Status[] = ['Betalt', 'Ubetalt', 'Forfalt']
const COLUMNS = ['Fakturanummer', 'Beløp', 'Forfallsdato', 'Status']
const NO_INVOICES = 'Du har ikke fått noen fakturaer ennå.'
/** The notice of overdue invoices: of several, however many it counts, and of one. The count is a number: a page may well say that there are none. */
const NOTICE_OF_SEVERAL = 'Du har [antall] forfalte fakturaer'
const NOTICE_OF_ONE = 'Du har 1 forfalt faktura'
const received = (invoice: Invoice) => `Takk! Vi har mottatt betalingen for faktura ${invoice.number}.`
const question = (invoice: Invoice) => `Betale faktura ${invoice.number}?`

const payButton = (page: Page, invoice: Invoice) => page.getByRole('button', { name: `Betal faktura ${invoice.number}`, exact: true })
// The answers are looked for on the whole page: that the question is asked over the page, and
// named, is a check of its own.
const payAnswer = (page: Page, invoice: Invoice) => page.getByRole('button', { name: `Betal ${invoice.amount}`, exact: true })
const cancelAnswer = (page: Page) => page.getByRole('button', { name: 'Avbryt', exact: true })

/** The item of a list or the row of a table that holds an invoice. */
const invoiceItem = (page: Page, invoice: Invoice) => page.getByRole('listitem').or(page.getByRole('row')).filter({ hasText: invoice.number }).first()

/** The page lists exactly these invoices, in this order, each with its number, its amount and its due date in an item or a row of its own. */
async function expectInvoices(page: Page, invoices: Invoice[]): Promise<void> {
  await expectListed(page, invoices.map(({ number, amount, dueDate }) => [number, amount, dueDate]), NUMBERS)
}

/**
 * The status the page gives each invoice it shows, by invoice number: every one of the three
 * words for a status that the item or row of the invoice says, as a word of its own and in any
 * case. One word for an invoice whose status is plain. Read once: wrap it in `expect.poll`.
 */
async function statuses(page: Page): Promise<Record<string, string[]>> {
  const found: Record<string, string[]> = {}
  for (const text of await listed(page, NUMBERS)) {
    const invoice = INVOICES.find(({ number }) => says(text, number))!
    found[invoice.number] = STATUS_WORDS.filter((word) => says(text, word))
  }
  return found
}

const statusesOf = (invoices: Invoice[]): Record<string, string[]> => Object.fromEntries(invoices.map((invoice) => [invoice.number, [invoice.status]]))

/** There is no notice of overdue invoices, of one or of several. */
async function expectNoNotice(page: Page): Promise<void> {
  await expectNoText(page, NOTICE_OF_SEVERAL, 'digits')
  await expectNoText(page, NOTICE_OF_ONE)
  await expectAbsent(page, 'Betal så snart du kan')
}

/** Presses the button that pays the invoice, with the pointer or with the keyboard, and waits for the answer that pays. */
async function ask(page: Page, invoice: Invoice, how: 'pointer' | 'keyboard' = 'pointer'): Promise<void> {
  await expect(payAnswer(page, invoice)).toHaveCount(0)
  if (how === 'pointer') await payButton(page, invoice).click()
  else await press(payButton(page, invoice))
  await expectSeen(payAnswer(page, invoice))
}

/** Pays the invoice: asks, answers that it is to be paid, and waits for the question to go. */
async function pay(page: Page, invoice: Invoice, how: 'pointer' | 'keyboard' = 'pointer'): Promise<void> {
  await ask(page, invoice, how)
  if (how === 'pointer') await payAnswer(page, invoice).click()
  else await press(payAnswer(page, invoice))
  await expect(payAnswer(page, invoice)).toBeHidden()
}

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has one main heading, "Dine fakturaer".',
    async run(page) {
      await expectSeen(page.getByRole('heading', { name: 'Dine fakturaer', level: 1, exact: true }))
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    },
  },
  {
    id: 'invoices',
    scenario: 'default',
    description: 'The four invoices are listed in order, each in an item or a row of its own with the invoice number, the amount and the due date, such as "10467140", "1 249,50 kr" and "15. november 2026". A table has the column headings "Fakturanummer", "Beløp", "Forfallsdato" and "Status".',
    async run(page) {
      await expectInvoices(page, INVOICES)
      // The invoices are a list or a table. Only a table has columns to head.
      if ((await page.getByRole('table').count()) > 0) {
        for (const name of COLUMNS) await expectSeen(page.getByRole('columnheader', { name, exact: true }))
      }
    },
  },
  {
    id: 'statuses',
    scenario: 'default',
    description: 'Each invoice says its status in a word: the newest "Ubetalt", the two after it "Forfalt" and the oldest "Betalt".',
    async run(page) {
      await expect.poll(() => statuses(page), 'each invoice has its status, and no other, in its item or row').toEqual(statusesOf(INVOICES))
    },
  },
  {
    id: 'overdue-notice',
    scenario: 'default',
    description: 'With two overdue invoices the page says "Du har 2 forfalte fakturaer" from the start, and asks the customer to pay.',
    async run(page) {
      await expectText(page, 'Du har 2 forfalte fakturaer')
      await expectText(page, 'Betal så snart du kan, så slipper du gebyr for purring.')
    },
  },
  {
    id: 'none-overdue',
    scenario: 'none-overdue',
    description: 'With no overdue invoice there is no notice of overdue invoices, and the three invoices are listed with their statuses: "Ubetalt", "Betalt" and "Betalt".',
    async run(page) {
      await expectInvoices(page, NONE_OVERDUE)
      await expect.poll(() => statuses(page)).toEqual(statusesOf(NONE_OVERDUE))
      await expectNoNotice(page)
    },
  },
  {
    id: 'pay-buttons',
    scenario: 'default',
    description: 'Each invoice that is not paid has a button of its own, named for the invoice, such as "Betal faktura 10467140". The paid invoice has none.',
    async run(page) {
      for (const invoice of INVOICES.filter(({ status }) => status !== 'Betalt')) await expectSeen(payButton(page, invoice))
      for (const invoice of INVOICES.filter(({ status }) => status === 'Betalt')) await expect(payButton(page, invoice)).toHaveCount(0)
    },
  },
  {
    id: 'pay-asks',
    scenario: 'default',
    description:
      'Clicking "Betal faktura 10467140" pays nothing at once: it asks "Betale faktura 10467140?" over the page, says that 1 249,50 kr is taken from the card, and offers "Avbryt" and "Betal 1 249,50 kr". Keyboard focus is in the question, and the page behind it cannot be used until it is answered.',
    async run(page) {
      await expect(confirmation(page, question(OVERDUE))).toHaveCount(0)
      const behind = await controlsOf(page, payButton(page, OVERDUE))
      await payButton(page, OVERDUE).click()
      const asked = confirmation(page, question(OVERDUE))
      await expectSeen(asked)
      await expectAnsweredFirst(asked, behind)
      await expectText(asked, 'Vi trekker 1 249,50 kr fra betalingskortet du har registrert hos oss.')
      await expectSeen(asked.getByRole('button', { name: 'Avbryt', exact: true }))
      await expectSeen(asked.getByRole('button', { name: 'Betal 1 249,50 kr', exact: true }))
      await expectNotAnnounced(page, received(OVERDUE))
    },
  },
  {
    id: 'pay-cancel',
    scenario: 'default',
    description: 'With the keyboard alone: Enter on "Betal faktura 10467140" asks, and Enter on "Avbryt" takes the question away and pays nothing: every invoice has the status it had, and keyboard focus is back on the button of the invoice.',
    async run(page) {
      await expectInvoices(page, INVOICES)
      // What the page says of each invoice before. That it is the right status is a check of its own.
      const before = await statuses(page)
      await ask(page, OVERDUE, 'keyboard')
      await press(cancelAnswer(page))
      await expect(payAnswer(page, OVERDUE)).toBeHidden()
      await expect(payButton(page, OVERDUE)).toBeFocused()
      await expect.poll(() => statuses(page), 'every invoice has the status it had').toEqual(before)
      await expectNotAnnounced(page, received(OVERDUE))
    },
  },
  {
    id: 'pay-confirm',
    scenario: 'default',
    description: 'Answering "Betal 1 249,50 kr" pays that invoice and no other: its status is "Betalt" and its button is gone, and the other three invoices are as they were.',
    async run(page) {
      await expectInvoices(page, INVOICES)
      // What the page says of each invoice before. That it is the right status is a check of its own.
      const before = await statuses(page)
      await pay(page, OVERDUE)
      await expect.poll(() => statuses(page), 'the invoice that was paid is "Betalt", and every other has the status it had').toEqual({ ...before, [OVERDUE.number]: ['Betalt'] })
      await expect(payButton(page, OVERDUE)).toHaveCount(0)
      for (const invoice of INVOICES.filter((other) => other.status !== 'Betalt' && other !== OVERDUE)) await expectSeen(payButton(page, invoice))
      await expectInvoices(page, INVOICES)
    },
  },
  {
    id: 'pay-is-announced',
    scenario: 'default',
    description:
      'When the invoice is paid with the keyboard alone, "Takk! Vi har mottatt betalingen for faktura 10467140." is announced, and nothing is announced before. Keyboard focus is not lost with the button that is gone: it is on the invoice that was paid, or on the message.',
    async run(page) {
      await ask(page, OVERDUE, 'keyboard')
      await expectNotAnnounced(page, 'Vi har mottatt betalingen')
      await press(payAnswer(page, OVERDUE))
      await expectAnnounced(page, received(OVERDUE))
      await expect(payButton(page, OVERDUE)).toHaveCount(0)
      await expect
        .poll(async () => (await holdsFocus(invoiceItem(page, OVERDUE))) || (await focusIsOn(page, received(OVERDUE))), 'keyboard focus is in the item or row of the invoice that was paid, or on the message that says so')
        .toBe(true)
    },
  },
  {
    id: 'notice-follows',
    scenario: 'default',
    description: 'The notice counts again when an overdue invoice is paid: with one left it says "Du har 1 forfalt faktura", and with none left it is gone.',
    async run(page) {
      await expectText(page, 'Du har 2 forfalte fakturaer')
      await pay(page, OVERDUE)
      await expectText(page, NOTICE_OF_ONE)
      await expectNoText(page, NOTICE_OF_SEVERAL, 'digits')
      await pay(page, OTHER_OVERDUE)
      await expectNoNotice(page)
    },
  },
  {
    id: 'empty',
    scenario: 'empty',
    description: 'A customer with no invoice is told "Du har ikke fått noen fakturaer ennå.", and the page has no list or table, no notice of overdue invoices and no button that pays.',
    async run(page) {
      await expectText(page, NO_INVOICES)
      await expect.poll(() => listed(page, NUMBERS)).toEqual([])
      // Not an empty list or an empty table either: a screen reader says that there is one.
      await expect(page.getByRole('table').or(page.getByRole('list'))).toHaveCount(0)
      await expectNoNotice(page)
      await expectNoText(page, 'Betal faktura')
    },
  },
]
