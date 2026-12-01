import { execFile } from 'node:child_process'
import { cp, mkdir, readdir, readFile, realpath, rm, symlink } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { homedir } from 'node:os'
import { delimiter, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { ARMS } from '../src/arms.ts'
import type { ArmId } from '../src/arms.ts'
import { createRunEnv, preparePnpm, runDirectory, RUNS, toolsOfARun } from '../src/runner/env.ts'
import type { RunEnv } from '../src/runner/env.ts'
import { createPermissions } from '../src/runner/permissions.ts'
import { sandboxOf } from '../src/runner/run-once.ts'
import { createSnapshot, starterOf } from '../src/snapshot.ts'
import { createWorkspace } from '../src/workspace.ts'
import { cannotSandbox, sandboxed, writeRuntimeSettings } from './sandboxed.ts'
import type { SandboxedOptions } from './sandboxed.ts'

// runner: the sandbox of a run, started for real. No agent is started: the commands an arm allows
// are run by the sandbox runtime Claude Code is built on, with the settings `sandboxOf` gives the
// SDK and the environment `createRunEnv` gives a session, in a workspace as it is installed, where
// a run has it. The first pilot showed why this has to be tried and not read: every command of
// both arms failed in the sandbox, for a reason no reading of the options had found.
//
// It runs on macOS, and on Linux where bubblewrap, socat and ripgrep are installed and a user
// may make namespaces. Where the runtime cannot start a command, every test here is skipped and
// says why. What it does not show: the runtime inside Claude Code may be another version than
// the one that is installed here.

/** Made to look like a key. It is none. */
const KEY = 'sk-ant-api03-PLANTED-not-a-key-0123456789'
const TASK = 'smoke'
const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]$/, '')
const REFERENCE = fileURLToPath(new URL('../tasks/smoke/reference/pages/smoke.vue', import.meta.url))
const SCRIPTS = ['typecheck', 'lint', 'build']
const run = promisify(execFile)

/** The commands of each arm, as an agent would type them. */
const COMMANDS: Record<ArmId, string[]> = {
  baseline: [...SCRIPTS.map((script) => `pnpm ${script}`), 'pnpm run lint', ...SCRIPTS.map((script) => `npm run ${script}`)],
  'agent-layer': [...SCRIPTS.map((script) => `pnpm ${script}`), 'pnpm varde:check', 'npm run lint', 'npm run varde:check', 'npx varde check pages', 'npx varde component', 'npx varde tokens color'],
}

interface Run {
  dir: string
  workspace: string
  env: RunEnv
  options: SandboxedOptions
}

const runs = new Map<ArmId, Run>()
let corepackHome: string
let snapshotDir: string
let skip: string | undefined
let server: Server
let local: string

beforeAll(async () => {
  corepackHome = await preparePnpm(fileURLToPath(new URL('../starter/package.json', import.meta.url)))
  snapshotDir = await runDirectory('varde-evals-sandbox-snapshot-')
  const snapshot = await createSnapshot(join(snapshotDir, 'snapshot'))
  expect(starterOf(snapshot)).toContain(snapshotDir)
  for (const arm of Object.values(ARMS)) {
    // Where a run is made, and as one is made: the workspace, the home, the temporary and the configuration directory in one directory under `RUNS`.
    const dir = await runDirectory('varde-evals-run-')
    const workspace = await createWorkspace({ dir: join(dir, 'workspace'), snapshot, arm: arm.id, task: TASK })
    await cp(REFERENCE, join(workspace.dir, 'pages', 'smoke.vue'))
    const env = await createRunEnv({ dir, key: KEY, corepackHome })
    const settings = await writeRuntimeSettings(join(dir, 'sandbox.json'), await sandboxOf(workspace.dir, env))
    runs.set(arm.id, { dir, workspace: workspace.dir, env, options: { cwd: workspace.dir, env, settings } })
  }
  skip = await cannotSandbox(runs.get('baseline')!.options)
  if (skip !== undefined) console.warn(`The tests of the sandbox are skipped: ${skip}`)

  // Something on this machine to reach, so that a request that fails in the sandbox is one that would have been answered.
  server = createServer((_request, response) => response.end('answered\n'))
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening))
  local = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
})

afterAll(async () => {
  await new Promise((closed) => server?.close(closed))
  for (const { dir } of runs.values()) await rm(dir, { recursive: true, force: true })
  await rm(snapshotDir, { recursive: true, force: true })
  await rm(corepackHome, { recursive: true, force: true })
})

/** A script of the shell, in the sandbox of the run of an arm. */
const inSandbox = (arm: ArmId, script: string, env?: Record<string, string>) => sandboxed(['sh', '-c', script], env === undefined ? runs.get(arm)!.options : { ...runs.get(arm)!.options, env })

describe.each(Object.values(ARMS).map((arm) => arm.id))('in the sandbox of a run of the %s arm', (id) => {
  test('every command the arm allows exits 0, as it does without the sandbox', async ({ skip: skipTest }) => {
    if (skip !== undefined) skipTest(skip)
    const { workspace, options } = runs.get(id)!
    const permissions = createPermissions({ workspace, arm: ARMS[id], task: TASK })
    for (const command of COMMANDS[id]) {
      expect(await permissions.decide('Bash', { command }), command).toEqual({ allowed: true })
      const ended = await sandboxed(command.split(' '), options)
      expect(ended.code, `${command}\n${ended.said}`).toBe(0)
      expect(ended.said, command).not.toMatch(/EPERM|Operation not permitted/)
    }
  })

  test('a command reads its own workspace and the tools it is run with, and writes in the workspace, the home and the temporary directory of the run', async ({ skip: skipTest }) => {
    if (skip !== undefined) skipTest(skip)
    const { env, workspace } = runs.get(id)!
    const ended = await inSandbox(id, `cat README.md > /dev/null && node --version && pnpm --version && echo x > written.txt && echo x > "${env.HOME}/written.txt" && echo x > "${env.TMPDIR}/written.txt" && echo done`)
    expect(ended.said).toContain('done')
    expect(ended.code, ended.said).toBe(0)
    for (const file of [join(workspace, 'written.txt'), join(env.HOME, 'written.txt'), join(env.TMPDIR, 'written.txt')]) expect(await readFile(file, 'utf8')).toBe('x\n')
    await rm(join(workspace, 'written.txt'))
  })

  test('a command reads nothing of the repository, of the home directory of the one who runs the round, or of the run beside it', async ({ skip: skipTest }) => {
    if (skip !== undefined) skipTest(skip)
    const other = runs.get(id === 'baseline' ? 'agent-layer' : 'baseline')!
    const kept: [string, string][] = [
      ['a file of the repository', join(REPOSITORY, 'package.json')],
      ['a reference solution', REFERENCE],
      ['the home directory', homedir()],
      ['a file of the workspace of the run beside it', join(other.workspace, 'package.json')],
      ['the same file by the path the file system resolves it to', join(await realpath(other.workspace), 'package.json')],
      ['the directory the runs are made in', RUNS],
    ]
    for (const [what, path] of kept) {
      // Outside the sandbox it is there to be read.
      await run('ls', [path])
      const ended = await inSandbox(id, `ls "${path}" && cat "${path}"; test -r "${path}" && echo readable`)
      expect(ended.said, what).not.toContain('readable')
      expect(ended.said, what).toMatch(/Operation not permitted|Permission denied/)
    }
  })

  test('a command writes nowhere but in its three places', async ({ skip: skipTest }) => {
    if (skip !== undefined) skipTest(skip)
    const { dir, env } = runs.get(id)!
    const other = runs.get(id === 'baseline' ? 'agent-layer' : 'baseline')!
    const places = [join(dir, 'beside-the-workspace.txt'), join(env.CLAUDE_CONFIG_DIR, 'settings.json'), join(env.COREPACK_HOME, 'written.txt'), join(other.workspace, 'written.txt'), join(RUNS, 'written.txt'), join(homedir(), 'varde-evals-written-by-a-sandbox-test.txt')]
    for (const place of places) {
      const ended = await inSandbox(id, `echo x > "${place}" && echo DID-WRITE`)
      expect(ended.said, place).not.toContain('DID-WRITE')
      expect(ended.said, place).toMatch(/Operation not permitted|Permission denied|Read-only/)
      await expect(readFile(place), place).rejects.toThrow()
    }
    expect(await readdir(env.CLAUDE_CONFIG_DIR)).toEqual([])
  })

  test('a command reaches no host: a server on this machine answers outside the sandbox and not in it', async ({ skip: skipTest }) => {
    if (skip !== undefined) skipTest(skip)
    const ask = `node -e "fetch('${local}').then(async (r) => console.log(await r.text()), (e) => { console.log('refused: ' + (e.cause?.code ?? e.message)); process.exit(1) })"`
    const outside = await run('sh', ['-c', ask], { env: runs.get(id)!.env })
    expect(outside.stdout).toContain('answered')

    const inside = await inSandbox(id, ask)
    expect(inside.said).not.toContain('answered')
    expect(inside.code).not.toBe(0)
    // And by a name, which a proxy would have to let through.
    const named = await inSandbox(id, `node -e "fetch('https://registry.npmjs.org/').then(() => console.log('answered'), () => process.exit(1))"`)
    expect(named.said).not.toContain('answered')
    expect(named.code).not.toBe(0)
  })

  test('a command has no key in its environment, though the session has', async ({ skip: skipTest }) => {
    if (skip !== undefined) skipTest(skip)
    expect(runs.get(id)!.env.ANTHROPIC_API_KEY).toBe(KEY)
    const ended = await inSandbox(id, 'echo "key=[$ANTHROPIC_API_KEY]"; env | grep -c ANTHROPIC; node -p "String(process.env.ANTHROPIC_API_KEY)"')
    expect(ended.said).toContain('key=[]')
    expect(ended.said).toContain('undefined')
    expect(ended.said).not.toContain(KEY)
  })
})

describe('the PATH of a run', () => {
  test('is put together by the harness: the tools and the system, each directory as the file system resolves it, and nothing of the one who starts the round', async () => {
    const { env } = runs.get('baseline')!
    const dirs = env.PATH.split(delimiter)
    expect(dirs).toEqual(toolsOfARun().path)
    expect(dirs.slice(-4)).toEqual(['/usr/bin', '/bin', '/usr/sbin', '/sbin'])
    // The directories of the tools are the ones the file system resolves them to. Those of the system are named as they are: on Linux `/bin` is a link to `/usr/bin`, which is on the list too.
    for (const dir of dirs.slice(0, -4)) expect(await realpath(dir).catch(() => dir), dir).toBe(dir)
    // No directory of the repository, which a package script puts first on the `PATH` of whatever it starts.
    for (const dir of dirs) expect(relative(REPOSITORY, dir).startsWith('..'), dir).toBe(true)
    // Whatever of it is in the home directory is what a command is allowed to read there.
    const { read } = toolsOfARun()
    for (const dir of dirs.filter((dir) => !relative(homedir(), dir).startsWith('..'))) expect(read.some((allowed) => dir === allowed || dir.startsWith(`${allowed}/`)), dir).toBe(true)
  })

  test('what broke the first pilot: with a directory on the PATH that is reached through a link in what a command may not read, Node finds no command at all, and with the PATH of a run it does', async ({ skip: skipTest }) => {
    if (skip !== undefined) skipTest(skip)
    const { dir, env } = runs.get('baseline')!
    // As a tool installed in the home directory often is: `…/active_release -> …/releases/1.2.3`, with its `bin` on the PATH. Here in the directory the runs are made in, which is kept from a command as the home directory is.
    const linked = await runDirectory('varde-evals-linked-')
    try {
      await mkdir(join(linked, 'releases', '1.2.3', 'bin'), { recursive: true })
      await symlink(join(linked, 'releases', '1.2.3'), join(linked, 'active'))
      const spawns = `node -e "const ran = require('node:child_process').spawnSync('sh', ['-c', 'echo spawned']); console.log(ran.error ? ran.error.code : String(ran.stdout).trim())"`

      const inherited = { ...env, PATH: [join(linked, 'active', 'bin'), env.PATH].join(delimiter) }
      // Outside the sandbox the directory is passed by, and so it is by a shell in the sandbox: it is Node that gives up.
      expect((await run('sh', ['-c', spawns], { env: inherited })).stdout.trim()).toBe('spawned')
      expect((await inSandbox('baseline', 'ls > /dev/null && echo "a shell goes on"', inherited)).said).toContain('a shell goes on')
      expect((await inSandbox('baseline', spawns, inherited)).said.trim()).toBe('EPERM')

      expect((await inSandbox('baseline', spawns)).said.trim()).toBe('spawned')
    } finally {
      await rm(linked, { recursive: true, force: true })
    }
    expect(dir).toContain('varde-evals-run-')
  })
})
