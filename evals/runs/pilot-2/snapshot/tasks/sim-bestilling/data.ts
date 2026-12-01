// The data of the screen "Bestill nytt SIM". There is no server: an order is not kept, so every
// order of a scenario gets the same answer.

/** An order of a SIM card that is sent by post: who it is sent to, and where. */
export interface PhysicalSimOrder {
  type: 'physical'
  name: string
  /** The street and the house number. */
  address: string
  /** The four digits of the postal code. */
  postalCode: string
  city: string
}

/** An order of an eSIM: the address its QR code is sent to. */
export interface ESimOrder {
  type: 'esim'
  email: string
}

export type SimOrder = PhysicalSimOrder | ESimOrder

export type SaveResult = { ok: true } | { ok: false; message: string }

/** Orders the SIM. It goes well, but for the scenario `save-error`, where it answers with what went wrong. It does not look at what it is given. */
export function orderSim(order: SimOrder, scenario: string): Promise<SaveResult> {
  void order
  if (scenario === 'save-error') return Promise.resolve({ ok: false, message: 'Vi fikk ikke sendt bestillingen. Prøv igjen om litt.' })
  return Promise.resolve({ ok: true })
}
