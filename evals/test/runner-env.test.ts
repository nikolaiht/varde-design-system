import { execFile } from 'node:child_process'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { ARMS } from '../src/arms.ts'
import type { ArmId } from '../src/arms.ts'
import { createRunEnv, preparePnpm, RUN_ENV, toolsOfARun } from '../src/runner/env.ts'
import type { RunEnv } from '../src/runner/env.ts'
import { createPermissions } from '../src/runner/permissions.ts'
import { createSnapshot } from '../src/snapshot.ts'
import { createWorkspace } from '../src/workspace.ts'

// runner: the environment of a run, and the pnpm a run finds in it. Nothing is installed: the
// starter is copied as it is, which is enough for `pnpm` to be asked which pnpm it is.

/** Made to look like a key. It is none. */
const KEY = 'sk-ant-api03-PLANTED-not-a-key-0123456789'
const STARTER = fileURLToPath(new URL('../starter', import.meta.url))
const run = promisify(execFile)

let root: string
let corepackHome: string

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-env-'))
  corepackHome = await preparePnpm(join(STARTER, 'package.json'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
  await rm(corepackHome, { recursive: true, force: true })
})

test('a run has the variables that are declared, each with a reason, and nothing of the process that starts it', async () => {
  vi.stubEnv('VARDE_EVALS_SHOULD_NOT_LEAK', 'yes')
  try {
    const dir = join(root, 'env-1')
    await mkdir(dir)
    const env = await createRunEnv({ dir, key: KEY, corepackHome })

    expect(Object.keys(env).sort()).toEqual(Object.keys(RUN_ENV).sort())
    expect(env).toEqual({
      // Put together by the harness, and not the one of whoever starts the round.
      PATH: toolsOfARun().path.join(':'),
      HOME: join(dir, 'home'),
      TMPDIR: join(dir, 'tmp'),
      CLAUDE_CONFIG_DIR: join(dir, 'config'),
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
      ANTHROPIC_API_KEY: KEY,
      COREPACK_HOME: corepackHome,
      COREPACK_ENABLE_NETWORK: '0',
      npm_config_update_notifier: 'false',
    })
    expect(await readdir(env.HOME)).toEqual([])
    expect(await readdir(env.TMPDIR)).toEqual([])
    expect(env.PATH).not.toBe(process.env.PATH)
    expect(env.PATH.split(':').slice(-4)).toEqual(['/usr/bin', '/bin', '/usr/sbin', '/sbin'])
    expect(await readdir(env.CLAUDE_CONFIG_DIR)).toEqual([])
    for (const why of Object.values(RUN_ENV)) expect(why.length).toBeGreaterThan(20)
  } finally {
    vi.unstubAllEnvs()
  }
})

test('`pnpm --version` in a workspace, with the environment of a run and a registry that cannot be reached, answers the pnpm the starter names', async () => {
  const workspace = join(root, 'workspace')
  await cp(STARTER, workspace, { recursive: true, filter: (source) => !source.includes('node_modules') })
  const { packageManager } = JSON.parse(await readFile(join(workspace, 'package.json'), 'utf8')) as { packageManager: string }
  expect(packageManager).toBe('pnpm@10.30.3')

  const dir = join(root, 'run-1')
  await mkdir(dir)
  const env = await createRunEnv({ dir, key: KEY, corepackHome })
  // On top of what a run has: were corepack or pnpm to ask a registry all the same, it would ask one that is not there.
  const nowhere = { COREPACK_NPM_REGISTRY: 'http://registry.invalid', npm_config_registry: 'http://registry.invalid' }

  const { stdout, stderr } = await run('pnpm', ['--version'], { cwd: workspace, env: { ...env, ...nowhere } })
  expect(stdout.trim()).toBe('10.30.3')
  // Nothing was fetched, and nothing said that it would be.
  expect(stderr).not.toContain('download')
  // And nothing was left in the home of the run.
  expect(await readdir(env.HOME)).toEqual([])
})

test('a starter that names no exact version of a package manager is an error, and nothing is left behind', async () => {
  const manifest = join(root, 'package.json')
  await writeFile(manifest, '{ "packageManager": "pnpm@latest" }\n')
  await expect(preparePnpm(manifest)).rejects.toThrow('names no package manager with an exact version')
})

// What the commands of a run write, and where. The sandbox of a run lets a command write in three
// places: the workspace, the home of the run and its temporary directory. No sandbox is started
// here. Every command an arm allows is run in a workspace as it is installed, with the
// environment of a run, and the places a command is known to write to when it is given no other
// are looked at before and after: the directory of the run, where the pnpm of the starter is,
// and where npm and corepack keep things for the one who runs the tests. That nothing was
// written anywhere else on the machine is more than a test without a sandbox can see.
describe('the commands an arm allows, in a workspace as it is installed and with the environment of a run', () => {
  const TASK = 'smoke'
  const REFERENCE = fileURLToPath(new URL('../tasks/smoke/reference/pages/smoke.vue', import.meta.url))
  const SCRIPTS = ['typecheck', 'lint', 'build']
  /** The commands of each arm, as an agent would type them. */
  const COMMANDS: Record<ArmId, string[]> = {
    baseline: [...SCRIPTS.map((script) => `pnpm ${script}`), 'pnpm run lint', ...SCRIPTS.map((script) => `npm run ${script}`)],
    'agent-layer': [...SCRIPTS.map((script) => `pnpm ${script}`), 'pnpm varde:check', 'npm run lint', 'npm run varde:check', 'npx varde check pages', 'npx varde component', 'npx varde tokens color'],
  }

  /** Every file under a directory, as a path from it, or nothing when it is not there. */
  async function filesIn(dir: string): Promise<string[]> {
    const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])
    return entries.filter((entry) => !entry.isDirectory()).map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/')).sort()
  }

  /** Where a command writes when nothing tells it otherwise, for the one who runs the tests: none of it is a place of the run. */
  const ELSEWHERE = [join(homedir(), '.npm', '_logs'), join(homedir(), '.npm', '_npx'), join(homedir(), '.cache', 'node', 'corepack', 'lastKnownGood.json')]
  const elsewhere = async (): Promise<string[][]> => Promise.all(ELSEWHERE.map(filesIn))

  const runs = new Map<ArmId, { dir: string; workspace: string; env: RunEnv }>()

  beforeAll(async () => {
    const snapshot = await createSnapshot(join(root, 'snapshot'))
    for (const arm of Object.values(ARMS)) {
      const dir = join(root, `run-of-${arm.id}`)
      const workspace = await createWorkspace({ dir: join(dir, 'workspace'), snapshot, arm: arm.id, task: TASK })
      await cp(REFERENCE, join(workspace.dir, 'pages', 'smoke.vue'))
      runs.set(arm.id, { dir, workspace: workspace.dir, env: await createRunEnv({ dir, key: KEY, corepackHome }) })
    }
  })

  test.each(Object.values(ARMS).map((arm) => arm.id))('every command of the %s arm exits 0 and writes in the workspace, the home and the temporary directory of the run, and nowhere else that is looked at', async (id) => {
    const { dir, workspace, env } = runs.get(id)!
    const permissions = createPermissions({ workspace, arm: ARMS[id], task: TASK })
    const before = { pnpm: await filesIn(corepackHome), elsewhere: await elsewhere() }

    for (const command of COMMANDS[id]) {
      // The command is one the arm may run, and it is run as it is written.
      expect(await permissions.decide('Bash', { command }), command).toEqual({ allowed: true })
      const [program = '', ...args] = command.split(' ')
      const ended = await run(program, args, { cwd: workspace, env, maxBuffer: 64 * 1024 * 1024 }).then(
        () => ({ code: 0, said: '' }),
        (error: { code?: number; stdout?: string; stderr?: string }) => ({ code: error.code ?? 1, said: `${error.stdout ?? ''}${error.stderr ?? ''}` }),
      )
      expect(ended.code, `${command}\n${ended.said}`).toBe(0)
    }

    // The directory of the run holds what it held, and nothing was put in the configuration directory, which no command may write to.
    expect((await readdir(dir)).sort()).toEqual(['config', 'home', 'tmp', 'workspace'])
    expect(await readdir(env.CLAUDE_CONFIG_DIR)).toEqual([])
    // The pnpm of the starter was read and not added to, and nothing was left where the one who runs the tests has things kept.
    expect(await filesIn(corepackHome)).toEqual(before.pnpm)
    expect(await elsewhere()).toEqual(before.elsewhere)

    // What the sandbox has to allow, as it was found: npm and npx keep a log under the home, and only the arm that has them writes there.
    const inHome = await filesIn(env.HOME)
    if (id === 'baseline') expect(inHome.filter((file) => !file.startsWith('.npm/'))).toEqual([])
    else expect(inHome.some((file) => file.startsWith('.npm/_logs/'))).toBe(true)
    for (const file of inHome) expect(file.startsWith('.npm/'), file).toBe(true)
  })
})
