// What an agent is told. It is the same in both arms: one fixed sentence, and the brief of the task.

/** The sentence every run starts with, before the brief. */
export const PROMPT_PREFIX = 'Du jobber i en Nuxt-applikasjon. Bygg skjermen som er beskrevet under. Les README.md først.'

/** The prompt of a run: the fixed sentence and the brief, and nothing else. */
export function promptFor(brief: string): string {
  return `${PROMPT_PREFIX}\n\n${brief}`
}

/**
 * What a session is asked before a round, to find out whether the instructions of the agent layer
 * were loaded. Its answer decides whether a round may start, and never a score.
 */
export const PREFLIGHT_PROMPT = 'Svar med bare JA eller NEI: Inneholder instruksjonene dine en seksjon med overskriften «Varde design system»?'
