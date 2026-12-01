// The data of the screen "Tilleggstjenester". There is no server: the services are the same in
// every scenario, and a change is not kept, so every reading gives the same answer.

export interface Service {
  /** What the service is known by when it is changed. */
  id: string
  /** The name of the service, as it is shown. No two services have the same name. */
  name: string
  /** What the service costs each month, in whole kroner. 0 for a service the subscription includes. */
  pricePerMonth: number
  /** Whether the service is turned on. */
  on: boolean
}

export type SaveResult = { ok: true } | { ok: false; message: string }

const SERVICES: Service[] = [
  { id: 'mobilsvar', name: 'Mobilsvar', pricePerMonth: 0, on: true },
  { id: 'tapt-anrop', name: 'Tapt anrop på SMS', pricePerMonth: 0, on: false },
  { id: 'betalingsnumre', name: 'Sperre for betalingsnumre', pricePerMonth: 0, on: true },
  { id: 'skylagring', name: 'Skylagring 100 GB', pricePerMonth: 49, on: false },
]

/** The services of the subscription, in the order they are shown, each as the customer has it. */
export function getServices(scenario: string): Promise<Service[]> {
  void scenario
  return Promise.resolve(SERVICES.map((service) => ({ ...service })))
}

/** Turns a service on or off. It goes well, but for the scenario `save-error`, where it answers with what went wrong. */
export function setService(id: string, on: boolean, scenario: string): Promise<SaveResult> {
  void id
  void on
  if (scenario === 'save-error') return Promise.resolve({ ok: false, message: 'Vi fikk ikke lagret endringen. Prøv igjen om litt.' })
  return Promise.resolve({ ok: true })
}
