import { execFile } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { SandboxSettings } from '@anthropic-ai/claude-agent-sdk'

// A command run in the sandbox a run is given, without Claude Code: by the sandbox runtime that
// Claude Code is built on, `@anthropic-ai/sandbox-runtime`, which is published by itself. The
// settings of a run are the ones `sandboxOf` gives the SDK. This is the one place they are
// turned into the settings the runtime reads.

const runtime = dirname(createRequire(import.meta.url).resolve('@anthropic-ai/sandbox-runtime/package.json'))

/**
 * The settings of the runtime for the sandbox a run is given.
 *
 * The two are the same in what a run uses: `network.allowedDomains`, the four lists of
 * `filesystem`, and `credentials.envVars` have the same names and the same meaning in both
 * (`SandboxRuntimeConfigSchema`, `sandbox-runtime/dist/sandbox/sandbox-config.js`, and its
 * README under "Configuration"). What differs:
 *
 * - `enabled`, `failIfUnavailable`, `autoAllowBashIfSandboxed` and `allowUnsandboxedCommands`
 *   are for Claude Code, which decides whether a command is put in the sandbox at all. Here
 *   every command is.
 * - `network.strictAllowlist` says that a host that is not allowed is refused and not asked
 *   about. The runtime, run by itself, has no one to ask, and with an empty `allowedDomains` it
 *   reaches no host: "Empty array = no network access".
 * - The runtime wants `network.deniedDomains` and `filesystem.denyWrite` to be there. Both are empty.
 */
export function runtimeSettingsOf(sandbox: SandboxSettings): Record<string, unknown> {
  const { network, filesystem, credentials } = sandbox
  return {
    network: { allowedDomains: network?.allowedDomains ?? [], deniedDomains: [] },
    filesystem: { denyRead: filesystem?.denyRead ?? [], allowRead: filesystem?.allowRead ?? [], allowWrite: filesystem?.allowWrite ?? [], denyWrite: [] },
    ...(credentials === undefined ? {} : { credentials }),
  }
}

export interface Sandboxed {
  code: number
  /** What it wrote, to both streams. */
  said: string
}

export interface SandboxedOptions {
  cwd: string
  env: Record<string, string>
  /** The file the settings of the runtime were written to: see `writeRuntimeSettings`. */
  settings: string
}

/** Writes the settings of the runtime for the sandbox of a run to a file, and gives the file. */
export async function writeRuntimeSettings(file: string, sandbox: SandboxSettings): Promise<string> {
  await writeFile(file, `${JSON.stringify(runtimeSettingsOf(sandbox), null, 2)}\n`)
  return file
}

/**
 * Runs a command, as its words, in the sandbox, with the environment of a run, and waits for it.
 * The runtime is started by this Node, by its path: it is no command of a run, and is not on the
 * `PATH` of one.
 */
export function sandboxed(command: readonly string[], options: SandboxedOptions): Promise<Sandboxed> {
  return new Promise((resolve) => {
    execFile(process.execPath, [join(runtime, 'dist', 'cli.js'), '--settings', options.settings, ...command], { cwd: options.cwd, env: options.env, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ code: error === null ? 0 : typeof error.code === 'number' ? error.code : 1, said: `${stdout}${stderr}` })
    })
  })
}

/** Why the sandbox cannot be started on this machine, or `undefined` when it can: asked by starting it with a command that does nothing. */
export async function cannotSandbox(options: SandboxedOptions): Promise<string | undefined> {
  if (process.platform !== 'darwin' && process.platform !== 'linux') return `the runtime is not tried on ${process.platform}`
  const tried = await sandboxed(['true'], options)
  return tried.code === 0 ? undefined : `the sandbox runtime could not start a command here: ${tried.said.trim().slice(0, 400)}`
}
