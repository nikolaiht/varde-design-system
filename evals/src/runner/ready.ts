import { changesSince, FREEZE_FILE, freezeHashes, readFreezeHistory } from '../freeze.ts'
import type { Frozen } from '../freeze.ts'
import { git, NO_KEY } from './harness.ts'

// What has to be so before anything is started that calls the API: there is a key, the files that
// decide what an agent sees and what scores are the ones of the latest entry of the freeze, and
// everything is committed, so that the commit in the manifest says what the round was run with.

export interface Readiness {
  /** The environment the key is read from. */
  env: NodeJS.ProcessEnv
  /** The file the history of the freeze is in. */
  freezeFile: string
  /** The frozen files as they are now. */
  freezeHashes(): Promise<Frozen>
  /** What git says is not committed, one line for each file. */
  uncommitted(): Promise<string[]>
}

/** What says that nothing has been frozen. */
export const NO_FREEZE = 'There is no `evals/freeze.json` with an entry in it: the briefs, the checks and the arms have not been frozen. `pnpm evals freeze --name <name>` writes it.'

/** How many uncommitted files are named before the rest are counted. */
const NAMED = 5

/** The readiness of this repository, as it is now. */
export const REPOSITORY_READINESS: Readiness = {
  env: process.env,
  freezeFile: FREEZE_FILE,
  freezeHashes,
  uncommitted: async () => (await git(['status', '--porcelain'])).split('\n').filter((line) => line !== ''),
}

/**
 * Every reason a round cannot be started, one sentence for each. None when it can. The key is in
 * none of them.
 *
 * With `continued`, the path of a stored round from the repository, what is uncommitted under it
 * is no reason: a round that stopped is continued before it is committed, and what it stores is
 * what is being added to.
 */
export async function notReady(readiness: Readiness = REPOSITORY_READINESS, continued?: string): Promise<string[]> {
  const reasons: string[] = []
  if ((readiness.env.ANTHROPIC_API_KEY?.trim() ?? '') === '') reasons.push(NO_KEY)

  const latest = (await readFreezeHistory(readiness.freezeFile))?.at(-1)
  if (latest === undefined) reasons.push(NO_FREEZE)
  else reasons.push(...changesSince(latest, await readiness.freezeHashes()))

  // A line of git is two letters, a space and a path. An untracked directory is one line, with a slash at its end.
  const ofTheRound = (line: string): boolean => continued !== undefined && `${line.slice(3)}/`.startsWith(`${continued.replace(/\/$/, '')}/`)
  const uncommitted = (await readiness.uncommitted()).filter((line) => !ofTheRound(line))
  if (uncommitted.length > 0) {
    const more = uncommitted.length > NAMED ? `, and ${uncommitted.length - NAMED} more` : ''
    reasons.push(`There are uncommitted changes, so no commit says what would be run: ${uncommitted.slice(0, NAMED).map((line) => line.trim()).join(', ')}${more}.`)
  }
  return reasons
}
