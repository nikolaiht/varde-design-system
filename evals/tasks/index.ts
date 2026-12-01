import type { Task } from '../src/tasks.ts'

// Every task, in the order a round runs them. A task is a directory beside this file, named by its
// id: `brief.md`, `data.ts`, `acceptance.ts` and `reference/`. A task of the eval also has
// `variants/`: `raw`, the screen built from raw elements with no component of Varde, and for two
// tasks a screen that is known to be wrong. Of all this an agent is handed the brief and the data:
// a snapshot holds the data and nothing else of a task. The split is decided here and nowhere else.

export const TASKS: Pick<Task, 'id' | 'title' | 'split'>[] = [
  // Not a task of the eval: the smallest screen the harness can be tried on, from brief to score.
  { id: 'smoke', title: 'Varsler', split: 'harness' },
  { id: 'abonnement-oversikt', title: 'Dine abonnementer', split: 'dev' },
  { id: 'dataforbruk', title: 'Dataforbruk', split: 'dev' },
  { id: 'betalingsinfo', title: 'Betalingsinformasjon', split: 'dev' },
  { id: 'bytt-abonnement', title: 'Bytt abonnement', split: 'dev' },
  { id: 'si-opp', title: 'Si opp abonnement', split: 'dev' },
  { id: 'familie', title: 'Del data med familien', split: 'dev' },
  { id: 'driftsmelding', title: 'Driftsmeldinger', split: 'dev' },
  // Held out: nothing is tuned on what these three show.
  { id: 'faktura-liste', title: 'Dine fakturaer', split: 'held-out' },
  { id: 'tjenester', title: 'Tilleggstjenester', split: 'held-out' },
  { id: 'sim-bestilling', title: 'Bestill nytt SIM', split: 'held-out' },
]
