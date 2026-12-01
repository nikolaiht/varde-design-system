// The data of the screen "Dataforbruk". There is no server: the usage is read from the scenario,
// and what is bought is not kept, so every reading of a scenario gives the same answer.

export interface DataUsage {
  /** The name of the subscription the usage is of. */
  subscription: string
  /** Its mobile number, formatted as it is shown. */
  number: string
  /** The data the subscription includes each month, in gigabytes. */
  includedGb: number
  /** The data used so far this month, in gigabytes. `null` when the usage is not available. */
  usedGb: number | null
}

export type SaveResult = { ok: true } | { ok: false; message: string }

const USED: Record<string, number | null> = {
  default: 4.1,
  threshold: 8,
  warning: 8.6,
  full: 10,
  unknown: null,
}

/** The usage of the subscription this month. */
export function getDataUsage(scenario: string): Promise<DataUsage> {
  const usedGb = (Object.hasOwn(USED, scenario) ? USED[scenario] : USED.default) ?? null
  return Promise.resolve({ subscription: 'Varde 10 GB', number: '412 34 567', includedGb: 10, usedGb })
}

/** Buys 5 GB of extra data for the subscription. In the scenarios of this screen it always goes well. */
export function buyExtraData(scenario: string): Promise<SaveResult> {
  void scenario
  return Promise.resolve({ ok: true })
}
