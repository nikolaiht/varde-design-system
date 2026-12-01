// The data of the screen "Del data med familien". There is no server: the family is read from the
// scenario, and a member that is added is not kept, so every reading of a scenario gives the same
// answer.

export interface Member {
  id: string
  name: string
  /** The mobile number, formatted as it is shown. */
  number: string
  /** The data the member has used so far this month, in gigabytes. */
  usedGb: number
}

export interface Family {
  /** The data the family shares each month, in gigabytes. */
  poolGb: number
  /** The members, in the order they are shown. The first is the customer. */
  members: Member[]
}

export interface NewMember {
  name: string
  /** The mobile number: eight digits, with no spaces. */
  number: string
}

export type SaveResult = { ok: true } | { ok: false; message: string }

const MEMBERS: Member[] = [
  { id: 'medlem-1', name: 'Kari Nordmann', number: '412 34 567', usedGb: 12.5 },
  { id: 'medlem-2', name: 'Jonas Nordmann', number: '928 11 406', usedGb: 6 },
  { id: 'medlem-3', name: 'Ingrid Nordmann', number: '475 60 139', usedGb: 3.5 },
  { id: 'medlem-4', name: 'Emil Nordmann', number: '936 20 874', usedGb: 9.5 },
  { id: 'medlem-5', name: 'Sofie Nordmann', number: '401 77 215', usedGb: 14 },
]

/** How many of the members the family has in each scenario. */
const COUNT: Record<string, number> = { default: 3, empty: 1, full: 5 }

/** The family: the data it shares, and its members. The customer alone in the scenario `empty`, and five members in `full`. */
export function getFamily(scenario: string): Promise<Family> {
  const count = (Object.hasOwn(COUNT, scenario) ? COUNT[scenario] : COUNT.default) ?? 0
  return Promise.resolve({ poolGb: 50, members: MEMBERS.slice(0, count).map((member) => ({ ...member })) })
}

/** Adds a member to the family. In the scenarios of this screen it always goes well. */
export function addMember(member: NewMember, scenario: string): Promise<SaveResult> {
  void member
  void scenario
  return Promise.resolve({ ok: true })
}
