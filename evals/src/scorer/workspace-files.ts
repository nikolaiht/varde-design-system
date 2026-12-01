import { spawn } from 'node:child_process'
import { access, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { workspaceEnv } from '../workspace.ts'

// What every check needs of the workspace a run is scored in: which of its files are the run's,
// and a way to run a command in it that tells how the command ended and does not throw when it failed.

/** The workspace a run is scored in: the starter, every package of the snapshot, the data of the task and the run's files. */
export interface ScoringWorkspace {
  dir: string
  /** The id of the task the run is of. */
  task: string
}

/** The page a run is to write, as a path from the workspace. */
export function pageOf(task: string): string {
  return `pages/${task}.vue`
}

/** The directory of the components a run may write, as a path from the workspace. */
export function componentsOf(task: string): string {
  return `components/${task}`
}

/** Whether a path from the workspace, with forward slashes, is a file a run may have written. */
export function isRunFile(task: string, path: string): boolean {
  return path === pageOf(task) || path.startsWith(`${componentsOf(task)}/`)
}

export const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  )

/** The `.vue` files of the run in a workspace, as paths from it with forward slashes, in order. */
export async function runVueFiles({ dir, task }: ScoringWorkspace): Promise<string[]> {
  const files: string[] = []
  if (await exists(join(dir, pageOf(task)))) files.push(pageOf(task))
  const walk = async (directory: string): Promise<void> => {
    let entries
    try {
      entries = await readdir(join(dir, directory), { withFileTypes: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      throw error
    }
    for (const entry of entries) {
      if (entry.isDirectory()) await walk(`${directory}/${entry.name}`)
      else if (entry.name.endsWith('.vue')) files.push(`${directory}/${entry.name}`)
    }
  }
  await walk(componentsOf(task))
  return files.sort()
}

export interface Ended {
  /** The exit code, or `null` when the command was ended by a signal. */
  code: number | null
  stdout: string
  stderr: string
}

/** Runs a command in a workspace, with the environment a shell has, and waits for it to end. It is an error only when the command could not be started. */
export function runIn(dir: string, command: string, args: string[]): Promise<Ended> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: dir, env: workspaceEnv(), stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk))
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, stdout, stderr }))
  })
}

// The escape sequences a command colours its output with.
// eslint-disable-next-line no-control-regex
const ANSI = /\u001B\[[0-9;]*[A-Za-z]/g

export function withoutColours(text: string): string {
  return text.replace(ANSI, '')
}
