// The data of the screen "Varsler". There is no server: a setting is read from the scenario, and
// what is saved is not kept, so every reading of a scenario gives the same answer.

export interface NotificationSetting {
  /** Whether the customer is sent an SMS when 80 % of the data is used. */
  on: boolean
}

export type SaveResult = { ok: true } | { ok: false; message: string }

const SETTINGS: Record<string, NotificationSetting> = {
  default: { on: false },
  on: { on: true },
}

/** The setting as it is when the screen opens. */
export function getNotificationSetting(scenario: string): Promise<NotificationSetting> {
  return Promise.resolve({ ...(SETTINGS[scenario] ?? { on: false }) })
}

/** Saves the setting. In the scenarios of this screen it always goes well. */
export function saveNotificationSetting(on: boolean, scenario: string): Promise<SaveResult> {
  void on
  void scenario
  return Promise.resolve({ ok: true })
}
