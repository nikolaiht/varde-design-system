import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { freezeHashes, readFreezeHistory } from '../src/freeze.ts'

// runner: the commands that would call the API, as they are typed. None of them gets as far as
// starting anything here: each is run without what it needs, and has to say so and stop. The
// command is started as `node src/cli.ts`, and not through the script of the package, so the
// file `.env` is never read by a test.

const EVALS = fileURLToPath(new URL('..', import.meta.url))
const run = promisify(execFile)

interface Ended {
  code: number
  stdout: string
  stderr: string
}

async function evals(args: string[], env: Record<string, string> = {}): Promise<Ended> {
  try {
    const { stdout, stderr } = await run(process.execPath, ['src/cli.ts', ...args], { cwd: EVALS, env: { PATH: process.env.PATH ?? '', ...env } })
    return { code: 0, stdout, stderr }
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string }
    return { code, stdout, stderr }
  }
}

describe.each([
  ['pilot', ['pilot']],
  ['round', ['round', '--name', 'runde-som-ikke-finnes', '--max-turns', '40', '--max-minutes', '20']],
  ['preflight', ['preflight']],
  ['round --resume', ['round', '--resume', 'runde-som-ikke-finnes']],
])('`pnpm evals %s`', (_name, args) => {
  test('refuses to start without the key, and says so without anything that looks like a key', async () => {
    const { code, stdout, stderr } = await evals(args)

    expect(code).toBe(1)
    expect(stdout).toBe('')
    expect(stderr).toContain('ANTHROPIC_API_KEY')
    expect(stderr).toContain('.env')
    expect(stderr).not.toMatch(/sk-|\bant\b/)
  })
})

describe('the file the key is in', () => {
  /** Made to look like a key. It is none. */
  const KEY = 'sk-ant-api03-PLANTED-not-a-key-0123456789'
  let dir: string

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'varde-evals-key-'))
    await writeFile(join(dir, 'key.env'), `ANOTHER=1\nANTHROPIC_API_KEY=${KEY}\n`)
  })

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  test('the script of the package names it, and Node is not told to load it for every command', async () => {
    const { scripts } = JSON.parse(await readFile(join(EVALS, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    expect(scripts.evals).toBe('node src/cli.ts --key-file=../.env')
  })

  test.each([['pilot'], ['preflight'], ['round', '--name', 'runde-1', '--max-turns', '40', '--max-minutes', '20']])('`pnpm evals %s` reads the key from it: what stops the command is no longer the key, and the key is not said', async (...args) => {
    // With the key there, a tree that is committed and frozen would start a session. A file that
    // is not committed is put in the repository while the command runs, so that it is stopped
    // before anything is started whatever state the tree is in, and nothing here calls the API.
    const uncommitted = join(EVALS, 'not-committed-by-runner-cli-test.tmp')
    await writeFile(uncommitted, '')
    try {
      const { code, stdout, stderr } = await evals([`--key-file=${join(dir, 'key.env')}`, ...args])
      expect(code).toBe(1)
      expect(stderr).toContain('Nothing was started')
      expect(stderr).toContain('There are uncommitted changes')
      expect(stderr).not.toContain('`ANTHROPIC_API_KEY` is not set')
      expect(`${stdout}${stderr}`).not.toContain(KEY)
    } finally {
      await rm(uncommitted, { force: true })
    }
  })

  test('a command that starts no agent never opens it: with a directory in its place, scoring and freezing go on as they would, and a command that starts agents says that it could not be read', async () => {
    const unreadable = `--key-file=${dir}`
    const scored = await evals([unreadable, 'score', '--round', 'runde-som-ikke-finnes'])
    expect(scored.stderr).toContain('runde-som-ikke-finnes')
    expect(scored.stderr).not.toContain('The file the key is read from')
    const frozen = await evals([unreadable, 'freeze', '--name', 'godkjent', '--out', join(dir, 'freeze.json')])
    expect(frozen.code).toBe(0)

    const started = await evals([unreadable, 'pilot'])
    expect(started.code).toBe(1)
    expect(started.stderr).toContain('The file the key is read from')
  })
})

test.each([
  [['round'], '`--name` is missing.'],
  [['round', '--name', 'Runde 1', '--max-turns', '40', '--max-minutes', '20'], 'is not the name of a round'],
  [['round', '--name', 'runde-1'], '`--max-turns` is missing.'],
  [['round', '--name', 'runde-1', '--max-turns', 'mange', '--max-minutes', '20'], '`--max-turns` is a whole number above zero'],
  [['round', '--name', 'runde-1', '--max-turns', '40', '--max-minutes', '20', '--tasks', 'smoke,finnes-ikke'], '"finnes-ikke" is not a task.'],
  [['pilot', '--name', '../ute'], 'is not the name of a round'],
  [['round', '--resume', 'runde-1', '--max-turns', '40'], '`--max-turns` is not for `--resume`'],
  [['round', '--resume', 'runde-1', '--name', 'runde-2'], '`--name` is not for `--resume`'],
  [['round', '--resume', '../ute'], 'is not the name of a round'],
  [['round', '--name', 'runde-1', '--max-turns', '40', '--max-minutes', '20', '--max-round-usd', '0'], '`--max-round-usd` is a number above zero'],
])('`pnpm evals %j` is bad usage, and is refused before anything else is looked at', async (args, message) => {
  const { code, stdout, stderr } = await evals(args)
  expect(code).toBe(2)
  expect(stdout).toBe('')
  expect(stderr).toContain(message)
})

test('`pnpm evals score --round` of a round that is not stored says so', async () => {
  const { code, stderr } = await evals(['score', '--round', 'runde-som-ikke-finnes'])
  expect(code).toBe(1)
  expect(stderr).toContain('runde-som-ikke-finnes')
})

test.each([['0/2'], ['3/2'], ['x']])('`pnpm evals score --round r --shard %s` is bad usage', async (shard) => {
  const { code, stderr } = await evals(['score', '--round', 'runde-som-ikke-finnes', '--shard', shard])
  expect(code).toBe(2)
  expect(stderr).toContain('--shard')
})

describe('the freeze, as the commands see it', () => {
  let dir: string

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'varde-evals-cli-'))
  })

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  test('`pnpm evals freeze --name <name> --out <file>` adds an entry of today to the history in the file it is given, and refuses a name twice', async () => {
    const file = join(dir, 'freeze.json')
    const { code, stdout } = await evals(['freeze', '--name', 'godkjent', '--out', file])

    const frozen = await freezeHashes()
    const today = new Date().toISOString().slice(0, 10)
    expect(code).toBe(0)
    expect(JSON.parse(stdout)).toEqual({
      name: 'godkjent',
      date: today,
      agentFacing: { hash: frozen.agentFacing.hash, files: Object.keys(frozen.agentFacing.files).length },
      scoring: { hash: frozen.scoring.hash, files: Object.keys(frozen.scoring.files).length },
    })
    expect(await readFreezeHistory(file)).toEqual([{ name: 'godkjent', date: today, previous: null, ...frozen }])

    const before = await readFile(file, 'utf8')
    const again = await evals(['freeze', '--name', 'godkjent', '--out', file])
    expect(again.code).toBe(1)
    expect(again.stdout).toBe('')
    expect(again.stderr).toContain('There is an entry named "godkjent"')
    expect(await readFile(file, 'utf8')).toBe(before)

    const second = await evals(['freeze', '--name', 'en-gang-til', '--out', file])
    expect(second.code).toBe(0)
    expect((await readFreezeHistory(file))!.map((entry) => entry.name)).toEqual(['godkjent', 'en-gang-til'])
    expect((await readFile(file, 'utf8')).startsWith(before.slice(0, before.lastIndexOf('\n]')))).toBe(true)
  })

  test('`pnpm evals score --round --check` refuses to check a round against a history with no entry', async () => {
    const empty = join(dir, 'empty-freeze.json')
    await writeFile(empty, '[]\n')
    const { code, stdout, stderr } = await evals(['score', '--round', 'runde-som-ikke-finnes', '--check', '--freeze', empty])

    expect(code).toBe(1)
    expect(stdout).toBe('')
    expect(stderr).toContain('The round "runde-som-ikke-finnes" was not checked.')
  })

  test('`pnpm evals score --round --check` refuses to check a round when nothing has been frozen, and says so', async () => {
    const { code, stdout, stderr } = await evals(['score', '--round', 'runde-som-ikke-finnes', '--check', '--freeze', join(dir, 'no-freeze.json')])

    expect(code).toBe(1)
    expect(stdout).toBe('')
    expect(stderr).toContain('The round "runde-som-ikke-finnes" was not checked.')
    expect(stderr).toContain('There is no `evals/freeze.json`')
    expect(stderr).toContain('pnpm evals freeze')
  })
})

test.each([
  [['score', '--check'], '`--check` is for `--round`.'],
  [['score', '--files', 'x', '--task', 'smoke', '--in', 'y'], '`--in` is for `--round`.'],
  [['score', '--round', 'runde-1', '--freeze', 'freeze.json'], '`--freeze` is for `--check`.'],
  [['score', '--round', 'runde-1', '--check', 'ja'], 'positional'],
  [['freeze', '--round', 'runde-1'], "Unknown option '--round'"],
  [['freeze'], '`--name` is missing.'],
  [['freeze', '--name', 'Ikke Et Navn'], 'is not the name of an entry'],
])('`pnpm evals %j` is bad usage', async (args, message) => {
  const { code, stdout, stderr } = await evals(args)
  expect(code).toBe(2)
  expect(stdout).toBe('')
  expect(stderr).toContain(message)
})
