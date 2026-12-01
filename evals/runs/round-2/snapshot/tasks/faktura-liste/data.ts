// The data of the screen "Dine fakturaer". There is no server: the invoices are read from the
// scenario, and a payment is not kept, so every reading of a scenario gives the same answer.

/** `paid`: paid. `unpaid`: not paid, and not yet due. `overdue`: not paid, and past its due date. */
export type InvoiceStatus = 'paid' | 'unpaid' | 'overdue'

export interface Invoice {
  /** The invoice number, which no two invoices share. */
  number: string
  /** What the invoice is for, in kroner, formatted as it is shown. */
  amount: string
  /** The day the invoice is to be paid by, formatted as it is shown. */
  dueDate: string
  status: InvoiceStatus
}

export type SaveResult = { ok: true } | { ok: false; message: string }

const INVOICES: Record<string, Invoice[]> = {
  default: [
    { number: '10482317', amount: '449 kr', dueDate: '15. desember 2026', status: 'unpaid' },
    { number: '10467140', amount: '1 249,50 kr', dueDate: '15. november 2026', status: 'overdue' },
    { number: '10451962', amount: '498 kr', dueDate: '15. oktober 2026', status: 'overdue' },
    { number: '10436285', amount: '512,75 kr', dueDate: '15. september 2026', status: 'paid' },
  ],
  'none-overdue': [
    { number: '10482317', amount: '449 kr', dueDate: '15. desember 2026', status: 'unpaid' },
    { number: '10467140', amount: '1 249,50 kr', dueDate: '15. november 2026', status: 'paid' },
    { number: '10451962', amount: '498 kr', dueDate: '15. oktober 2026', status: 'paid' },
  ],
  empty: [],
}

/** The customer's invoices, the newest first, in the order they are shown. None in the scenario `empty`. */
export function getInvoices(scenario: string): Promise<Invoice[]> {
  return Promise.resolve((INVOICES[scenario] ?? INVOICES.default!).map((invoice) => ({ ...invoice })))
}

/**
 * Pays the invoice with this number from the card the customer has registered. It goes well for an
 * invoice of the scenario that is not paid, and answers with what went wrong for any other number.
 * Nothing is kept: the invoices are read as before.
 */
export function payInvoice(number: string, scenario: string): Promise<SaveResult> {
  const invoice = (INVOICES[scenario] ?? INVOICES.default!).find((one) => one.number === number)
  if (invoice === undefined || invoice.status === 'paid') return Promise.resolve({ ok: false, message: 'Noe gikk galt hos oss, og fakturaen er ikke betalt. Prøv igjen om litt.' })
  return Promise.resolve({ ok: true })
}
