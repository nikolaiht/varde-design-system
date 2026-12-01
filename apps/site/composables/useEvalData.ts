import type { Places, RoundsData, RoundView, TaskInfo } from '~/data/rounds'

// The eval rounds on a page. They are read from the stored files where the site is generated,
// and reach the browser as the data of the page that was written then: nothing is read, and
// nothing could be, in a browser. The reader, `data/rounds.ts`, is loaded on the server only.

/** What a page of one task shows: the task, and every round that has it, with the files of its runs. */
export interface TaskData {
  task: TaskInfo
  rounds: RoundView[]
}

/** What the page of the feedback loop shows: the rounds, and the write-up as it is in `docs/`, when it is there. */
export interface FeedbackLoopData extends RoundsData {
  writeUp: string | null
}

/** Never reached: every page is written when the site is generated, with its data. */
function onlyWhenGenerated(): never {
  throw createError({ statusCode: 500, statusMessage: 'The eval results are read when the site is generated, and this page was not.' })
}

/**
 * Where the stored files are, on the server. It is read before anything is waited for: what
 * comes after an `await` in a handler no longer knows which application it runs in.
 */
function storedPlaces(): Places & { writeUp: string } {
  return import.meta.server ? (useRuntimeConfig().evals as Places & { writeUp: string }) : { evals: '', rendered: '', writeUp: '' }
}

/** Every stored round, without the files of the runs. */
export function useRounds() {
  const places = storedPlaces()
  return useAsyncData('eval-rounds', async (): Promise<RoundsData> => {
    if (import.meta.server) {
      const { loadRounds } = await import('~/data/rounds')
      return loadRounds(places)
    }
    return onlyWhenGenerated()
  })
}

/** One task with its runs in every round that has it, and the files each run wrote. `null` when no stored round has the task. */
export function useTaskRuns(id: string) {
  const places = storedPlaces()
  return useAsyncData(`eval-task-${id}`, async (): Promise<TaskData | null> => {
    if (import.meta.server) {
      const { loadRounds } = await import('~/data/rounds')
      const { rounds, tasks } = await loadRounds(places, id)
      const task = tasks.find((known) => known.id === id)
      if (task === undefined) return null
      return { task, rounds: rounds.filter((round) => round.tasks.includes(id)).map((round) => ({ ...round, runs: round.runs.filter((run) => run.task === id) })) }
    }
    return onlyWhenGenerated()
  })
}

/** The rounds, and the write-up of the feedback loop. */
export function useFeedbackLoop() {
  const places = storedPlaces()
  return useAsyncData('eval-feedback-loop', async (): Promise<FeedbackLoopData> => {
    if (import.meta.server) {
      const { loadRounds, loadText } = await import('~/data/rounds')
      return { ...(await loadRounds(places)), writeUp: (await loadText(places.writeUp)) ?? null }
    }
    return onlyWhenGenerated()
  })
}
