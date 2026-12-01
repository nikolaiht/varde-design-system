/**
 * Warnings and errors that something outside this repository writes and that say nothing about
 * the code under test. Each entry is the start of the message, with the reason it is allowed.
 * Empty: nothing needs it today.
 */
const ALLOWED: string[] = []

const calls: string[] = []

/**
 * Records every `console.warn` and `console.error` from now on, in place of printing it: the
 * test that caused it fails with the message, or takes it on purpose. An allowed message is
 * printed as usual. Vue reports its warnings with `console.warn`.
 */
export function recordConsoleCalls(): void {
  for (const level of ['warn', 'error'] as const) {
    const write = console[level]
    console[level] = (...args: unknown[]) => {
      const message = args.map(String).join(' ')
      if (ALLOWED.some((start) => message.startsWith(start))) write(...args)
      else calls.push(`console.${level}: ${message}`)
    }
  }
}

/** The calls recorded since this was last asked for. Asking empties the record. */
export function takeConsoleCalls(): string[] {
  return calls.splice(0)
}
