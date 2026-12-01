import { spawn } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { join } from 'node:path'
import { workspaceEnv } from '../workspace.ts'

// The application a workspace has built, served on this machine: `.output/server/index.mjs`, the
// server `nuxt build` writes.
//
// That server runs what an agent wrote: the script of a page is run when the page is rendered.
// So it is started under the permission model of Node, with one thing allowed: to read the files
// of the build it serves. It cannot read any other file, write any, start a process or a worker,
// or load a native addon. Its environment is the one of a workspace, which has no key. The
// permission model of this Node does not cover the network: the server can open a connection.

/**
 * The flags the server is started with. `--permission` turns the permission model on, under
 * which nothing of the file system, no child process, no worker, no native addon and no WASI is
 * allowed but what a flag allows, and the one flag here allows reading the build.
 */
export function serverFlags(dir: string): string[] {
  const built = join(dir, '.output')
  // As it is written and as the file system resolves it: the model asks for the path a file is opened by.
  const ways = [...new Set([built, realpathSync(built)])]
  return ['--permission', ...ways.map((way) => `--allow-fs-read=${way}`)]
}

/** How long the server gets to say that it listens. */
const START_TIMEOUT = 60_000

/** The line the server writes when it listens, with the address it listens on. */
const LISTENING = /^Listening on (http:\/\/\S+)\s*$/

export interface Served {
  /** Where the application answers, such as `http://127.0.0.1:51234`. */
  origin: string
  /** Stops the server, and waits until it has ended. */
  stop(): Promise<void>
}

/**
 * Starts the server of a built workspace on a port of its own. The port is `0`, so the system
 * hands out one that is free, and the server says which: two servers started at the same time
 * never ask for the same one. Stop it in a `finally`.
 */
export function serve(dir: string): Promise<Served> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...serverFlags(dir), '.output/server/index.mjs'], {
      cwd: dir,
      // Reachable from this machine only. `NODE_ENV` is what the Nuxt documentation says to run the server with.
      env: { ...workspaceEnv(), NITRO_PORT: '0', NITRO_HOST: '127.0.0.1', NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const ended = new Promise<void>((done) => child.on('close', () => done()))
    const stop = async (): Promise<void> => {
      child.kill()
      await ended
    }

    let said = ''
    const fail = (why: string): void => {
      clearTimeout(timer)
      void stop().then(() => reject(new Error(`The server of ${dir} ${why}:\n${said}`)))
    }
    const timer = setTimeout(() => fail('did not say that it listens'), START_TIMEOUT)
    const read = (chunk: string): void => {
      said += chunk
      // Only a line that has ended is read: what has come of a line so far may stop in the middle of the address.
      const whole = said.slice(0, said.lastIndexOf('\n') + 1)
      const origin = whole.split('\n').flatMap((line) => LISTENING.exec(line)?.[1] ?? [])[0]
      if (origin === undefined) return
      clearTimeout(timer)
      resolve({ origin, stop })
    }
    child.stdout.setEncoding('utf8').on('data', read)
    child.stderr.setEncoding('utf8').on('data', read)
    child.on('error', (error) => fail(`could not be started (${error.message})`))
    child.on('close', (code) => fail(`ended with the exit code ${code} before it listened`))
  })
}
