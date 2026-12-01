import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, readdir, readFile, readlink, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { ARMS } from './arms.ts'
import type { Arm, ArmId } from './arms.ts'
import { copyTarballs, lockfileFor, manifestFor, pnpm, starterOf, taskDataOf, workspaceEnv } from './snapshot.ts'
import type { Snapshot } from './snapshot.ts'

export { workspaceEnv }

// A workspace: a fresh copy of the starter with the packages of a snapshot installed, in one of the
// arms, with the data of one task. It is what an agent is started in, and what a stored run is
// scored in. Everything in it is taken from the snapshot, and nothing from the repository as it
// is now: the starter, the data, the tarballs and the lockfile. Nothing in it says where the
// repository is, and it holds no link back to it: the tarballs it installs from are copied into it.

export interface WorkspaceOptions {
  /** Where the workspace is made. It is created, and must not exist. */
  dir: string
  snapshot: Snapshot
  /** `scoring` installs all three packages and runs no init. */
  arm: ArmId | 'scoring'
  /** The task whose data, as the snapshot has it, is written to `data/<id>.ts`, when the task has any. */
  task: string
  /** A directory whose `pages/` and `components/` are copied in, over what the starter has. */
  files?: string
}

const MANIFEST = 'package.json'
const LOCKFILE = 'pnpm-lock.yaml'

type Kind = Pick<Arm, 'packages' | 'init'>

/** What a workspace for scoring has: every package, so that the check of `@varde/agent` is there, and nothing an agent reads. */
const SCORING: Kind = { packages: ['tokens', 'vue', 'agent'], init: false }

const run = promisify(execFile)

/**
 * SHA-256, as hexadecimal, of every file in a directory outside `node_modules`, the lockfile
 * among them: of each one's path from the directory and its bytes, in the order of the paths.
 */
async function hashOf(dir: string): Promise<string> {
  const hash = createHash('sha256')
  const add = async (directory: string, prefix: string): Promise<void> => {
    const entries = await readdir(directory, { withFileTypes: true })
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      const path = join(directory, entry.name)
      const name = `${prefix}${entry.name}`
      if (entry.isDirectory()) {
        if (name !== 'node_modules') await add(path, `${name}/`)
        continue
      }
      hash.update(`${name}\0`)
      hash.update(entry.isSymbolicLink() ? await readlink(path) : await readFile(path))
      hash.update('\0')
    }
  }
  await add(dir, '')
  return hash.digest('hex')
}

/** Copies a directory into another, when it is there. */
async function copyIfThere(from: string, to: string): Promise<void> {
  try {
    await cp(from, to, { recursive: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

/**
 * Makes a workspace: the starter of the snapshot, the packages of the arm installed from the
 * snapshot with pnpm, the data of the task, and `varde init` run when the arm has it. The files
 * in `files` are put in before anything is installed.
 *
 * It installs from the lockfile the snapshot has for those packages, offline, so every workspace
 * made from a snapshot has the same versions of everything, whenever it is made, and making one
 * asks no registry for anything. Nothing is written
 * to the snapshot, so any number of workspaces can be made from it at the same time.
 *
 * `hash` covers every file outside `node_modules`, the lockfile among them. Two workspaces made
 * from the same options, but for `dir`, have the same hash.
 *
 * When it cannot be made, nothing is left in `dir`.
 */
export async function createWorkspace(options: WorkspaceOptions): Promise<{ dir: string; hash: string }> {
  const { dir, snapshot, task } = options
  const kind: Kind = options.arm === 'scoring' ? SCORING : ARMS[options.arm]
  // The id becomes part of two paths.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(task)) throw new Error(`"${task}" is not the id of a task: lower-case letters, digits and hyphens.`)

  await mkdir(dirname(dir), { recursive: true })
  try {
    await mkdir(dir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error(`${dir} exists already, so no workspace was made there.`, { cause: error })
    throw error
  }

  try {
    // Read first: a snapshot without the lockfile is found out before anything is copied.
    const lockfile = await lockfileFor(snapshot, kind.packages)
    await cp(starterOf(snapshot), dir, { recursive: true })
    await writeFile(join(dir, MANIFEST), await manifestFor(snapshot, kind.packages))
    await copyTarballs(snapshot, kind.packages, dir)

    const data = await taskDataOf(snapshot, task)
    if (data !== undefined) {
      await mkdir(join(dir, 'data'))
      await writeFile(join(dir, 'data', `${task}.ts`), data)
    }

    if (options.files !== undefined) for (const name of ['pages', 'components']) await copyIfThere(join(options.files, name), join(dir, name))

    await writeFile(join(dir, LOCKFILE), lockfile)
    // From the store alone, which has every package of the lockfile since the snapshot was made: nothing is resolved and nothing is fetched.
    await pnpm(dir, ['install', '--frozen-lockfile', '--offline', '--ignore-workspace'])

    // The command of the package that was just installed, as `.mcp.json` names it.
    if (kind.init) await run(process.execPath, ['node_modules/@varde/agent/dist/cli.js', 'init'], { cwd: dir, env: workspaceEnv() })

    return { dir, hash: await hashOf(dir) }
  } catch (error) {
    await rm(dir, { recursive: true, force: true })
    throw error
  }
}
