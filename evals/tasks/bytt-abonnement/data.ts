// The data of the screen "Bytt abonnement". There is no server: the plans are the same in every
// scenario, and a change of plan is not kept, so every reading gives the same answer.

export interface Plan {
  /** What the plan is known by when it is changed to. */
  id: string
  /** The name of the plan, as it is shown. */
  name: string
  /** The data the plan includes each month, in gigabytes. */
  dataGb: number
  /** What the plan costs each month, in whole kroner. */
  pricePerMonth: number
}

export interface PlanOffer {
  /** The mobile number of the subscription that is changed, formatted as it is shown. */
  number: string
  /** The `id` of the plan the customer has today. It is one of `plans`. */
  currentPlanId: string
  /** Every plan, the one the customer has among them, in the order they are shown. */
  plans: Plan[]
  /** The day a change made now applies from, as it is shown. */
  validFrom: string
}

export type SaveResult = { ok: true } | { ok: false; message: string }

const PLANS: Plan[] = [
  { id: 'varde-5', name: 'Varde 5 GB', dataGb: 5, pricePerMonth: 249 },
  { id: 'varde-10', name: 'Varde 10 GB', dataGb: 10, pricePerMonth: 349 },
  { id: 'varde-15', name: 'Varde 15 GB', dataGb: 15, pricePerMonth: 399 },
  { id: 'varde-30', name: 'Varde 30 GB', dataGb: 30, pricePerMonth: 499 },
]

/** The plans the customer can change between, and the one the customer has. */
export function getPlans(scenario: string): Promise<PlanOffer> {
  void scenario
  return Promise.resolve({ number: '412 34 567', currentPlanId: 'varde-10', plans: PLANS.map((plan) => ({ ...plan })), validFrom: '1. januar' })
}

/** Changes the subscription to the plan with this `id`. In the scenario of this screen it always goes well. */
export function changePlan(planId: string, scenario: string): Promise<SaveResult> {
  void planId
  void scenario
  return Promise.resolve({ ok: true })
}
