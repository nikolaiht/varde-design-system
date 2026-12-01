// The data of the screen "Si opp abonnement". There is no server: the subscription is the same in
// every scenario, and a cancellation is not kept, so every reading gives the same answer.

/** Why the customer cancels: the price, the coverage, a change to another operator, or no need of the subscription. */
export type Reason = 'price' | 'coverage' | 'other-operator' | 'not-needed'

export interface Cancellation {
  /** The name of the subscription that is cancelled. */
  subscription: string
  /** Its mobile number, formatted as it is shown. */
  number: string
  /** The last day of the subscription if it is cancelled now, as it is shown. */
  endDate: string
}

export type SaveResult = { ok: true } | { ok: false; message: string }

/** The subscription the customer is about to cancel, and when it would end. */
export function getCancellation(scenario: string): Promise<Cancellation> {
  void scenario
  return Promise.resolve({ subscription: 'Varde 10 GB', number: '412 34 567', endDate: '31. desember 2026' })
}

/** Cancels the subscription. It goes well, but for the scenario `save-error`, where it answers with what went wrong. */
export function cancelSubscription(reason: Reason, scenario: string): Promise<SaveResult> {
  void reason
  if (scenario === 'save-error') return Promise.resolve({ ok: false, message: 'Vi fikk ikke sagt opp abonnementet. Prøv igjen om litt.' })
  return Promise.resolve({ ok: true })
}
