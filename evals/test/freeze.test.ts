import { appendFile, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { changesSince, entryAfter, entryHash, freeze, freezeHashes, hashOfFiles, historyProblems, readFreezeHistory, sameFiles } from '../src/freeze.ts'
import type { FreezeEntry, Frozen } from '../src/freeze.ts'
import { TASKS } from '../tasks/index.ts'

// The freeze, tried on a copy of the repository's files in a temporary directory: nothing is
// frozen here, and no freeze file is written into the repository. The tests of the history run
// in the order they are written in: each adds to the file the one before it left.

const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url))

/** What is copied: more than is frozen, so that a test can change something that is not. */
const COPIED = ['evals/tasks', 'evals/starter', 'evals/locks', 'evals/src', 'evals/test/freeze.test.ts', 'packages/vue/README.md', 'packages/vue/e2e/checks.ts', 'packages/tokens/README.md', 'packages/agent/src/init/templates.ts', 'pnpm-lock.yaml']

let root: string
let frozen: Frozen

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-freeze-'))
  for (const path of COPIED) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await cp(join(REPOSITORY, path), join(root, path), { recursive: true, filter: (source) => !/[/\\](?:node_modules|\.nuxt|\.output)$/.test(source) })
  }
  frozen = await freezeHashes(root)
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

/** Which of the two hashes are another while `path` has one more character, which is taken away again. */
async function changes(path: string): Promise<{ agentFacing: boolean; scoring: boolean }> {
  const before = await readFile(join(root, path))
  await appendFile(join(root, path), ' ')
  try {
    const now = await freezeHashes(root)
    return { agentFacing: now.agentFacing.hash !== frozen.agentFacing.hash, scoring: now.scoring.hash !== frozen.scoring.hash }
  } finally {
    await writeFile(join(root, path), before)
  }
}

test('what an agent sees is what it is asked, given and may do: every file by its path from the repository', () => {
  const paths = Object.keys(frozen.agentFacing.files)
  expect(paths).toEqual([...paths].sort())
  for (const { id } of TASKS) for (const file of ['brief.md', 'data.ts']) expect(paths).toContain(`evals/tasks/${id}/${file}`)
  for (const path of [
    'evals/src/arms.ts',
    'evals/src/runner/permissions.ts',
    'evals/src/runner/prompt.ts',
    'evals/src/runner/run-once.ts',
    'evals/src/runner/env.ts',
    'evals/src/runner/model.ts',
    'evals/src/runner/agent-layer.ts',
    'evals/src/runner/outcome.ts',
    'evals/locks/tokens+vue.yaml',
    'evals/locks/tokens+vue+agent.yaml',
    'evals/starter/README.md',
    'evals/starter/package.json',
    'evals/starter/pages/index.vue',
    'evals/starter/composables/useScenario.ts',
    'packages/vue/README.md',
    'packages/tokens/README.md',
    'packages/agent/src/init/templates.ts',
  ])
    expect(paths).toContain(path)
  // Nothing that scores, and nothing no agent is given.
  expect(paths.filter((path) => /acceptance\.ts$|\/scorer\/|\/(?:reference|variants)\/|evals\/src\/tasks\.ts$|evals\/tasks\/index\.ts$/.test(path))).toEqual([])
  for (const hash of [frozen.agentFacing.hash, ...Object.values(frozen.agentFacing.files)]) expect(hash).toMatch(/^[0-9a-f]{64}$/)
})

test('every file of the runner is among what an agent sees', async () => {
  const runner = (await readdir(join(root, 'evals/src/runner'), { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
  expect(runner.length).toBeGreaterThan(10)
  expect(Object.keys(frozen.agentFacing.files).filter((path) => path.startsWith('evals/src/runner/'))).toHaveLength(runner.length)
})

test('what scores is the checks of every task, the list of the tasks, the helpers of the checks, the whole scorer, and what the scorer is run with', async () => {
  const paths = Object.keys(frozen.scoring.files)
  expect(paths).toEqual([...paths].sort())
  for (const { id } of TASKS) expect(paths).toContain(`evals/tasks/${id}/acceptance.ts`)
  for (const path of [
    'evals/tasks/index.ts',
    'evals/src/tasks.ts',
    'evals/src/scorer/aggregate.ts',
    'evals/src/scorer/score-run.ts',
    'evals/src/scorer/wilson.ts',
    'evals/src/scorer/checks/a11y.ts',
    'evals/src/scorer/checks/acceptance.ts',
    'packages/vue/e2e/checks.ts',
    'evals/src/workspace.ts',
    'evals/src/snapshot.ts',
    'evals/src/tarball.ts',
    'evals/src/store.ts',
    'evals/src/freeze.ts',
    'pnpm-lock.yaml',
  ])
    expect(paths).toContain(path)
  // Every file of the scorer, in every directory of it.
  const scorer = (await readdir(join(root, 'evals/src/scorer'), { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
  expect(paths.filter((path) => path.startsWith('evals/src/scorer/'))).toHaveLength(scorer.length)
  // Nothing an agent sees, and nothing that decides no score.
  expect(paths.filter((path) => /brief\.md$|data\.ts$|\/starter\/|\/(?:reference|variants)\/|README\.md$|arms\.ts$/.test(path))).toEqual([])
  expect(Object.keys(frozen.agentFacing.files).filter((path) => paths.includes(path))).toEqual([])
  expect(frozen.scoring.hash).toMatch(/^[0-9a-f]{64}$/)
  expect(frozen.scoring.hash).not.toBe(frozen.agentFacing.hash)
})

test('the same files give the same hashes wherever they are', async () => {
  expect(await freezeHashes(root)).toEqual(frozen)
  expect(await freezeHashes()).toEqual(frozen)
})

test.each([
  ['a brief', 'evals/tasks/dataforbruk/brief.md'],
  ['the data of a task', 'evals/tasks/faktura-liste/data.ts'],
  ['a file of the starter', 'evals/starter/nuxt.config.ts'],
  ['the README of the starter', 'evals/starter/README.md'],
  ['the arms', 'evals/src/arms.ts'],
  ['what an agent may do', 'evals/src/runner/permissions.ts'],
  ['what an agent is told', 'evals/src/runner/prompt.ts'],
  ['the options a session is started with', 'evals/src/runner/run-once.ts'],
  ['the environment a session is started with', 'evals/src/runner/env.ts'],
  ['the model', 'evals/src/runner/model.ts'],
  ['how a round is run', 'evals/src/runner/run-round.ts'],
  ['a lockfile a workspace is installed from', 'evals/locks/tokens+vue.yaml'],
  ['the README of the components', 'packages/vue/README.md'],
  ['the README of the tokens', 'packages/tokens/README.md'],
  ['what `varde init` writes', 'packages/agent/src/init/templates.ts'],
])('one character of %s changes what an agent sees, and not what scores', async (_what, path) => {
  expect(await changes(path)).toEqual({ agentFacing: true, scoring: false })
})

test.each([
  ['the acceptance checks of a task', 'evals/tasks/si-opp/acceptance.ts'],
  ['the list of the tasks, with the split', 'evals/tasks/index.ts'],
  ['what the checks find things with', 'evals/src/tasks.ts'],
  ['the scorer', 'evals/src/scorer/score-run.ts'],
  ['a check of the scorer', 'evals/src/scorer/checks/a11y.ts'],
  ['how a round is made into numbers', 'evals/src/scorer/aggregate.ts'],
  ['what axe is run with', 'packages/vue/e2e/checks.ts'],
  ['how a scoring workspace is made', 'evals/src/workspace.ts'],
  ['how a snapshot is made', 'evals/src/snapshot.ts'],
  ['how a tarball is written', 'evals/src/tarball.ts'],
  ['how a score is stored', 'evals/src/store.ts'],
  ['which files are frozen', 'evals/src/freeze.ts'],
  ['the lockfile of the repository', 'pnpm-lock.yaml'],
])('one character of %s changes what scores, and not what an agent sees', async (_what, path) => {
  expect(await changes(path)).toEqual({ agentFacing: false, scoring: true })
})

test.each([
  ['a reference solution', 'evals/tasks/dataforbruk/reference/pages/dataforbruk.vue'],
  ['a screen built from raw elements', 'evals/tasks/dataforbruk/variants/raw/pages/dataforbruk.vue'],
  ['a test', 'evals/test/freeze.test.ts'],
  ['the command line', 'evals/src/cli.ts'],
])('neither is another when %s changes', async (_what, path) => {
  expect(await changes(path)).toEqual({ agentFacing: false, scoring: false })
})

test('what an install or a build leaves in the starter is not the starter, and a new file of the starter is', async () => {
  await mkdir(join(root, 'evals/starter/node_modules/noe'), { recursive: true })
  await writeFile(join(root, 'evals/starter/node_modules/noe/index.js'), '')
  await mkdir(join(root, 'evals/starter/.nuxt'))
  await writeFile(join(root, 'evals/starter/.nuxt/nuxt.d.ts'), '')
  expect(await freezeHashes(root)).toEqual(frozen)

  await writeFile(join(root, 'evals/starter/pages/ny.vue'), '<template><p>Ny</p></template>\n')
  try {
    const added = await freezeHashes(root)
    expect(added.agentFacing.hash).not.toBe(frozen.agentFacing.hash)
    expect(added.scoring.hash).toBe(frozen.scoring.hash)
    expect(Object.keys(added.agentFacing.files)).toContain('evals/starter/pages/ny.vue')
  } finally {
    await rm(join(root, 'evals/starter/pages/ny.vue'))
  }
})

describe('the history of the freeze', () => {
  const FIRST = { name: 'godkjent', date: '2026-12-01' }
  let file: string
  let first: FreezeEntry

  beforeAll(() => {
    file = join(root, 'freeze.json')
  })

  test('a file that is not there holds no history', async () => {
    expect(await readFreezeHistory(file)).toBeUndefined()
  })

  test('freezing begins the history: one entry, with its name, its date and the hashes of both groups, and nothing of where the files are', async () => {
    first = await freeze({ ...FIRST, file, repository: root })
    expect(first).toEqual({ ...FIRST, previous: null, ...frozen })
    expect(await readFreezeHistory(file)).toEqual([first])
    const text = await readFile(file, 'utf8')
    expect(text).toBe(`${JSON.stringify([first], null, 2)}\n`)
    expect(Object.keys(JSON.parse(text)[0] as object)).toEqual(['name', 'date', 'previous', 'agentFacing', 'scoring'])
    expect(text).not.toContain(root)
  })

  test('freezing again adds an entry after the ones that are there, which are left as they were, byte for byte', async () => {
    const before = await readFile(file, 'utf8')
    await appendFile(join(root, 'evals/tasks/si-opp/acceptance.ts'), '\n// En rettet sjekk.\n')
    const second = await freeze({ name: 'rettet-sjekk', date: '2026-12-02', file, repository: root })

    // What an agent sees is as it was, so a round of the first entry is a round of this one too.
    expect(second.agentFacing).toEqual(first.agentFacing)
    expect(second.scoring.hash).not.toBe(first.scoring.hash)
    // Each entry holds the hash of the one before it.
    expect(second.previous).toBe(entryHash(first))
    expect(second.previous).toMatch(/^[0-9a-f]{64}$/)
    expect(await readFreezeHistory(file)).toEqual([first, second])
    const after = await readFile(file, 'utf8')
    const kept = before.slice(0, before.lastIndexOf('\n]'))
    expect(after.startsWith(`${kept},\n`)).toBe(true)
    expect(after.length).toBeGreaterThan(before.length)
  })

  test('a name that an entry has already is refused, and nothing is written', async () => {
    const before = await readFile(file, 'utf8')
    await appendFile(join(root, 'evals/tasks/si-opp/brief.md'), '\n')
    await expect(freeze({ name: 'godkjent', date: '2026-12-03', file, repository: root })).rejects.toThrow('There is an entry named "godkjent"')
    await expect(freeze({ name: 'rettet-sjekk', date: '2026-12-03', file, repository: root })).rejects.toThrow('An entry is never written again')
    expect(await readFile(file, 'utf8')).toBe(before)
  })

  test('a file that was changed by hand is not added to: its entries would be written again', async () => {
    const edited = join(root, 'edited-freeze.json')
    const history = (await readFreezeHistory(file))!
    await writeFile(edited, JSON.stringify(history))
    await expect(freeze({ name: 'ny', date: '2026-12-03', file: edited, repository: root })).rejects.toThrow('nothing was added to it')
    expect(await readFile(edited, 'utf8')).toBe(JSON.stringify(history))
  })

  test.each([
    ['is not JSON', '{ not json'],
    ['holds the hashes of one time and no list', JSON.stringify({ files: {}, hash: 'a'.repeat(64) })],
    ['has an entry without a name', JSON.stringify([{ date: '2026-12-01', agentFacing: { hash: 'a'.repeat(64), files: {} }, scoring: { hash: 'b'.repeat(64), files: {} } }])],
    ['has an entry with something that is no hash', JSON.stringify([{ name: 'x', date: '2026-12-01', agentFacing: { hash: 'kort', files: {} }, scoring: { hash: 'b'.repeat(64), files: {} } }])],
  ])('a file that %s is not read as a history, and is not frozen over', async (_what, text) => {
    const broken = join(root, 'broken-freeze.json')
    await writeFile(broken, text)
    await expect(readFreezeHistory(broken)).rejects.toThrow('does not hold the history of a freeze')
    await expect(freeze({ name: 'ny', date: '2026-12-03', file: broken, repository: root })).rejects.toThrow('does not hold the history of a freeze')
    expect(await readFile(broken, 'utf8')).toBe(text)
  })

  describe('an entry that was changed by hand is found out when the history is read', () => {
    let history: FreezeEntry[]
    const tampered = (name: string) => join(root, `tampered-${name}.json`)
    const asWritten = (entries: FreezeEntry[]): string => `${JSON.stringify(entries, null, 2)}\n`

    /** A group with one file of it changed, and the hash of the group made again from its files. */
    const changed = (group: Frozen['scoring'], path: string): Frozen['scoring'] => {
      const files = { ...group.files, [path]: 'f'.repeat(64) }
      return { hash: hashOfFiles(files), files }
    }

    async function notRead(name: string, entries: FreezeEntry[], why: string): Promise<void> {
      const text = asWritten(entries)
      await writeFile(tampered(name), text)
      await expect(readFreezeHistory(tampered(name))).rejects.toThrow(why)
      // And nothing is frozen on top of it.
      await expect(freeze({ name: 'ny', date: '2026-12-04', file: tampered(name), repository: root })).rejects.toThrow('is not the history of a freeze as `pnpm evals freeze` wrote it')
      expect(await readFile(tampered(name), 'utf8')).toBe(text)
    }

    beforeAll(async () => {
      history = (await readFreezeHistory(file))!
      expect(history).toHaveLength(2)
      expect(historyProblems(history)).toEqual([])
    })

    test('the hashes of the latest entry are replaced by those of the files as they are now, and its list of files is left', async () => {
      // A brief is changed, and instead of freezing again the two hashes are written into the latest entry.
      const [first, latest] = history as [FreezeEntry, FreezeEntry]
      const now = { agentFacing: changed(latest.agentFacing, 'evals/tasks/si-opp/brief.md'), scoring: latest.scoring }
      const edited = { ...latest, agentFacing: { hash: now.agentFacing.hash, files: latest.agentFacing.files } }
      // Without the check it would pass for the files as they are now.
      expect(changesSince(edited, now)).toEqual([])
      await notRead('hashes', [first, edited], 'The hash of what an agent sees in the entry "rettet-sjekk" is not the hash of the files the entry lists.')
    })

    test('an earlier entry is changed, its hash made to fit its files', async () => {
      const [first, latest] = history as [FreezeEntry, FreezeEntry]
      await notRead('earlier', [{ ...first, scoring: changed(first.scoring, 'evals/src/tasks.ts') }, latest], 'The entry "rettet-sjekk" does not hold the hash of the entry before it, "godkjent"')
      await notRead('date', [{ ...first, date: '2026-11-01' }, latest], 'The entry "rettet-sjekk" does not hold the hash of the entry before it, "godkjent"')
    })

    test('an entry is taken out, or put in', async () => {
      const [first, latest] = history as [FreezeEntry, FreezeEntry]
      await notRead('taken-out', [latest], 'The first entry, "rettet-sjekk", names an entry before it.')
      const between = entryAfter([first], { name: 'imellom', date: '2026-12-01', agentFacing: first.agentFacing, scoring: first.scoring })
      await notRead('put-in', [first, between, latest], 'The entry "rettet-sjekk" does not hold the hash of the entry before it, "imellom"')
    })

    test('two entries have one name', async () => {
      const [first, latest] = history as [FreezeEntry, FreezeEntry]
      const again = entryAfter([first, latest], { name: 'godkjent', date: '2026-12-03', agentFacing: latest.agentFacing, scoring: latest.scoring })
      await notRead('names', [first, latest, again], 'Two entries are named "godkjent".')
    })

    test('a history that holds together is read, however many entries it has', async () => {
      const longer = [...history]
      for (const name of ['tre', 'fire', 'fem']) longer.push(entryAfter(longer, { name, date: '2026-12-05', agentFacing: longer.at(-1)!.agentFacing, scoring: changed(longer.at(-1)!.scoring, `evals/src/${name}.ts`) }))
      await writeFile(tampered('longer'), asWritten(longer))
      expect(await readFreezeHistory(tampered('longer'))).toEqual(longer)
    })
  })

  test('what has changed since an entry is said for each group, with the files and what the change leads to', async () => {
    const entry: FreezeEntry = { ...FIRST, previous: null, ...frozen }
    expect(changesSince(entry, frozen)).toEqual([])
    expect(sameFiles(entry, frozen)).toBe(true)

    const other = (group: Frozen['scoring'], path: string) => ({ hash: 'f'.repeat(64), files: { ...group.files, [path]: 'f'.repeat(64) } })
    const seen = changesSince(entry, { ...frozen, agentFacing: other(frozen.agentFacing, 'evals/tasks/si-opp/brief.md') })
    expect(seen).toHaveLength(1)
    expect(seen[0]).toContain('What an agent sees is not what was frozen as "godkjent"')
    expect(seen[0]).toContain('evals/tasks/si-opp/brief.md')
    expect(seen[0]).toContain('followed by a new round')

    const scored = changesSince(entry, { ...frozen, scoring: other(frozen.scoring, 'evals/src/tasks.ts') })
    expect(scored).toHaveLength(1)
    expect(scored[0]).toContain('What scores is not what was frozen as "godkjent"')
    expect(scored[0]).toContain('evals/src/tasks.ts')
    expect(scored[0]).toContain('every stored round is scored again')

    const both = { agentFacing: other(frozen.agentFacing, 'evals/starter/ny.vue'), scoring: other(frozen.scoring, 'evals/src/tasks.ts') }
    expect(changesSince(entry, both)).toHaveLength(2)
    expect(sameFiles(entry, both)).toBe(false)
  })
})
