import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { freezeHashes } from '../freeze.ts'
import { createSnapshot, fillStore, readSnapshot, starterOf } from '../snapshot.ts'
import type { Snapshot } from '../snapshot.ts'
import { createWorkspace } from '../workspace.ts'
import type { WorkspaceOptions } from '../workspace.ts'
import { preparePnpm } from './env.ts'

// What a round needs of the machine it is run on, beside the agent: a snapshot, workspaces, and
// what the repository is at. A test of the runner passes its own, so that it packs and installs nothing.

export interface Harness {
  createSnapshot(dir: string): Promise<Snapshot>
  /** The snapshot a round that is continued was started with, from where it is stored. */
  readSnapshot(dir: string): Promise<Snapshot>
  /** Makes the directory the runs find the pnpm of the starter in, and gives it: see `preparePnpm`. It is removed when the round is over. */
  preparePnpm(snapshot: Snapshot): Promise<string>
  createWorkspace(options: WorkspaceOptions): Promise<{ dir: string; hash: string }>
  /** The commit the repository is at. */
  commit(): Promise<string>
  /** The hash of what an agent sees, of the files that are frozen, as they are now. */
  agentFacingHash(): Promise<string>
}

export const REPOSITORY: string = fileURLToPath(new URL('../../..', import.meta.url))

const run = promisify(execFile)

/** Runs git in the repository and gives what it printed. */
export async function git(args: string[]): Promise<string> {
  return (await run('git', args, { cwd: REPOSITORY })).stdout
}

export const HARNESS: Harness = {
  createSnapshot: (dir) => createSnapshot(dir),
  readSnapshot: async (dir) => {
    const snapshot = await readSnapshot(dir)
    // Workspaces are installed offline, and the store may have been cleared since the round was started.
    await fillStore(snapshot)
    return snapshot
  },
  preparePnpm: (snapshot) => preparePnpm(join(starterOf(snapshot), 'package.json')),
  createWorkspace,
  commit: async () => (await git(['rev-parse', 'HEAD'])).trim(),
  agentFacingHash: async () => (await freezeHashes()).agentFacing.hash,
}

/** What says that there is no key. It names the variable, and holds nothing that looks like a key. */
export const NO_KEY = '`ANTHROPIC_API_KEY` is not set. The key goes in the file `.env` at the root of the repository, which is not committed.'

/** The API key of an environment. It is an error when there is none. */
export function keyOf(env: NodeJS.ProcessEnv): string {
  const key = env.ANTHROPIC_API_KEY?.trim() ?? ''
  if (key === '') throw new Error(NO_KEY)
  return key
}
