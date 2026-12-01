// The data of the screen "Betalingsinformasjon". There is no server: what the customer has is the
// same in every scenario, and what is saved is not kept, so every reading gives the same answer.

/** How the invoice reaches the customer: by e-mail, as an eFaktura in the customer's bank, or on paper. */
export type Delivery = 'email' | 'efaktura' | 'paper'

export interface PaymentInfo {
  /** The address the invoice, or the notice of a new invoice, is sent to. */
  email: string
  delivery: Delivery
}

export type SaveResult = { ok: true } | { ok: false; message: string }

/** What the customer has when the screen opens. */
export function getPaymentInfo(scenario: string): Promise<PaymentInfo> {
  void scenario
  return Promise.resolve({ email: 'kari.nordmann@example.no', delivery: 'efaktura' })
}

/** Saves the address and the delivery. It goes well, but for the scenario `save-error`, where it answers with what went wrong. */
export function savePaymentInfo(info: PaymentInfo, scenario: string): Promise<SaveResult> {
  void info
  if (scenario === 'save-error') return Promise.resolve({ ok: false, message: 'Vi fikk ikke lagret endringene. Prøv igjen om litt.' })
  return Promise.resolve({ ok: true })
}
