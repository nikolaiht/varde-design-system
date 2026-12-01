import { expectAnnounced, expectNotAnnounced, expectOn, expectSeen, pressSpace, toggle } from '../../src/tasks.ts'
import type { AcceptanceCheck, Scenario } from '../../src/tasks.ts'

export const scenarios: Scenario[] = [
  { id: 'default', description: 'The SMS alert is off.' },
  { id: 'on', description: 'The SMS alert is on.' },
]

const SETTING = 'SMS-varsel ved 80 % dataforbruk'
const SAVED = 'Innstillingen er lagret'

export const acceptance: AcceptanceCheck[] = [
  {
    id: 'heading',
    scenario: 'default',
    description: 'The page has the main heading "Varsler".',
    async run(page) {
      await expectSeen(page.getByRole('heading', { name: 'Varsler', level: 1, exact: true }))
    },
  },
  {
    id: 'off-from-the-start',
    scenario: 'default',
    description: 'The setting "SMS-varsel ved 80 % dataforbruk" can be turned on and off, and is off when the customer has it off.',
    async run(page) {
      await expectOn(toggle(page, SETTING), false)
    },
  },
  {
    id: 'on-from-the-start',
    scenario: 'on',
    description: 'The setting is on when the customer has it on.',
    async run(page) {
      await expectOn(toggle(page, SETTING))
    },
  },
  {
    id: 'turn-on',
    scenario: 'default',
    description: 'Turning the setting on with the keyboard takes effect at once, and "Innstillingen er lagret" is announced.',
    async run(page) {
      const setting = toggle(page, SETTING)
      await expectOn(setting, false)
      await expectNotAnnounced(page, SAVED)
      await pressSpace(setting)
      await expectOn(setting)
      await expectAnnounced(page, SAVED)
    },
  },
  {
    id: 'turn-off',
    scenario: 'on',
    description: 'Turning the setting off with a click takes effect at once, and "Innstillingen er lagret" is announced.',
    async run(page) {
      const setting = toggle(page, SETTING)
      await expectOn(setting)
      await setting.click()
      await expectOn(setting, false)
      await expectAnnounced(page, SAVED)
    },
  },
]
