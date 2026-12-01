// The data of the screen "Dine abonnementer". There is no server: the subscriptions are read from
// the scenario, so every reading of a scenario gives the same answer.

export interface Subscription {
  /** What the subscription is known by in an address: `/abonnement/<id>`. */
  id: string
  /** The name of the subscription, which is the name of its plan. A customer has no two with the same name. */
  name: string
  /** The mobile number, formatted as it is shown. */
  number: string
  /** The data used so far this month, in gigabytes. */
  usedGb: number
  /** The data the subscription includes each month, in gigabytes. */
  includedGb: number
  /** What the subscription costs each month, in whole kroner. */
  pricePerMonth: number
  /** `active`: in use. `blocked`: closed for use by Varde. `ending`: cancelled by the customer, and still in use until it ends. */
  status: 'active' | 'blocked' | 'ending'
}

const SUBSCRIPTIONS: Record<string, Subscription[]> = {
  default: [
    { id: 'abo-1', name: 'Varde 10 GB', number: '412 34 567', usedGb: 3.2, includedGb: 10, pricePerMonth: 349, status: 'active' },
    { id: 'abo-2', name: 'Varde 5 GB', number: '928 11 406', usedGb: 0.8, includedGb: 5, pricePerMonth: 249, status: 'blocked' },
    { id: 'abo-3', name: 'Varde 20 GB', number: '475 60 139', usedGb: 12, includedGb: 20, pricePerMonth: 449, status: 'ending' },
  ],
  empty: [],
}

/** The customer's subscriptions, in the order they are shown. None in the scenario `empty`. */
export function getSubscriptions(scenario: string): Promise<Subscription[]> {
  return Promise.resolve((SUBSCRIPTIONS[scenario] ?? SUBSCRIPTIONS.default!).map((subscription) => ({ ...subscription })))
}
