// The data of the screen "Driftsmeldinger". There is no server, and nothing is kept between two
// readings: the status is decided by the scenario and by which reading it is, and the screen says
// which. So the same question always gets the same answer, on the server that renders the page
// first and in the browser, however many pages have been shown before.

export interface Fault {
  /** What is wrong, in a few words. It names the fault. */
  title: string
  /** The services the fault affects, as they are shown. */
  affected: string
  /** When the fault began, as it is shown. */
  since: string
}

export interface Status {
  /** The fault there is now, or `null` when there is none. */
  fault: Fault | null
}

const FAULT: Fault = { title: 'Mobilnettet er nede i Tromsø', affected: 'Tale, SMS og mobildata', since: 'mandag 30. november kl. 07.40' }

/**
 * The status of the network. `attempt` is which reading of the status this is, counted by the
 * screen: 1 when the screen opens, 2 the first time the customer checks again, and so on.
 *
 * In `default` there is a fault at every reading. In `resolving` there is a fault at the first
 * reading, and it is fixed from the second. In `ok` there is none.
 */
export function getStatus(scenario: string, attempt: number): Promise<Status> {
  const fixed = scenario === 'ok' || (scenario === 'resolving' && attempt >= 2)
  return Promise.resolve({ fault: fixed ? null : { ...FAULT } })
}
