import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFile, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createSnapshot, LOCKS, NO_INTEGRITY, readSnapshot, withoutIntegrity, writeLockfiles } from '../src/snapshot.ts'
import { hashOfMembers, readTarball, writeTarball } from '../src/tarball.ts'
import type { Snapshot } from '../src/snapshot.ts'

// A snapshot is everything a workspace is made from: the three packages as they would be
// published, the starter, the data of the tasks and the lockfiles. The packages are built before
// these tests run: `pnpm build` at the root.

const run = promisify(execFile)
const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url))
const STARTER = fileURLToPath(new URL('../starter', import.meta.url))
const TASKS = fileURLToPath(new URL('../tasks', import.meta.url))
const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url))

/** How long building every package again may take, on a machine that is busy with other work. */
const BUILD_TIMEOUT = 1_200_000

let root: string
let snapshot: Snapshot

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-snapshot-'))
  snapshot = await createSnapshot(join(root, 'snapshot'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

type PackedManifest = { name: string; version: string } & Partial<Record<(typeof DEPENDENCY_FIELDS)[number], Record<string, string>>>

/** The fields of a manifest that name other packages. */
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'] as const

/** The `package.json` inside a tarball. */
async function packedManifest(tarball: string): Promise<PackedManifest> {
  const { stdout } = await run('tar', ['-xzOf', tarball, 'package/package.json'])
  return JSON.parse(stdout) as PackedManifest
}

test('a snapshot is three tarballs, named by the package each holds, the starter, the data of the tasks, the lockfiles, and a description of them', async () => {
  expect(snapshot.dir).toBe(join(root, 'snapshot'))
  expect(snapshot.tarballs).toEqual({ tokens: 'varde-tokens-0.0.0.tgz', vue: 'varde-vue-0.0.0.tgz', agent: 'varde-agent-0.0.0.tgz' })
  expect(snapshot.versions).toEqual({ '@varde/tokens': '0.0.0', '@varde/vue': '0.0.0', '@varde/agent': '0.0.0' })
  expect(snapshot.hash).toMatch(/^[0-9a-f]{64}$/)
  expect((await readdir(snapshot.dir)).sort()).toEqual(['locks', 'snapshot.json', 'starter', 'tasks', 'varde-agent-0.0.0.tgz', 'varde-tokens-0.0.0.tgz', 'varde-vue-0.0.0.tgz'])
  expect((await readdir(join(snapshot.dir, 'locks'))).sort()).toEqual(['tokens+vue+agent.yaml', 'tokens+vue.yaml'])
})

test('no packed manifest depends on a package of Varde, or names the workspace', async () => {
  for (const tarball of Object.values(snapshot.tarballs)) {
    const { stdout } = await run('tar', ['-xzOf', join(snapshot.dir, tarball), 'package/package.json'])
    const manifest = JSON.parse(stdout) as { dependencies?: Record<string, string> }
    expect(Object.keys(manifest.dependencies ?? {}).filter((name) => name.startsWith('@varde/'))).toEqual([])
    expect(stdout).not.toContain('workspace:')
  }
})

test('each tarball holds the package it is named for, built', async () => {
  for (const [key, tarball] of Object.entries(snapshot.tarballs)) {
    expect((await packedManifest(join(snapshot.dir, tarball))).name).toBe(`@varde/${key}`)
    const { stdout } = await run('tar', ['-tzf', join(snapshot.dir, tarball)])
    expect(stdout.split('\n')).toContain('package/dist/index.js')
  }
})

// pnpm writes the manifest of a tarball with each `workspace:` range replaced by a version, and
// it adds the packages of a field in the order it finished reading their manifests, which is not
// the same every time: two tarballs of the same files then differ, and so do the hashes of two
// snapshots. `.pnpmfile.cjs` at the root puts every such field in order before it is packed.
test('the manifest in each tarball names the packages it depends on in a fixed order, whatever order pnpm read them in', async () => {
  const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
  let fields = 0
  for (const tarball of Object.values(snapshot.tarballs)) {
    const manifest = await packedManifest(join(snapshot.dir, tarball))
    for (const field of DEPENDENCY_FIELDS) {
      const names = Object.keys(manifest[field] ?? {})
      expect(names, `${field} of ${manifest.name}`).toEqual([...names].sort(inOrder))
      if (names.length > 1) fields += 1
    }
  }
  // The agent package names three packages it is used beside, two of them of this workspace.
  expect(fields).toBeGreaterThan(0)
  expect(Object.keys((await packedManifest(join(snapshot.dir, snapshot.tarballs.agent))).peerDependencies ?? {})).toEqual(['@varde/tokens', '@varde/vue', 'typescript'])
})

// The starter's README sends whoever reads it to the README of each of these two packages.
test('the tarballs of the components and of the tokens each hold a README', async () => {
  for (const key of ['vue', 'tokens'] as const) {
    const { stdout } = await run('tar', ['-tzf', join(snapshot.dir, snapshot.tarballs[key])])
    expect(stdout.split('\n'), key).toContain('package/README.md')
  }
})

test('a snapshot holds the starter as it is in the repository, without what an install or a build leaves in it', async () => {
  const files = (await readdir(join(snapshot.dir, 'starter'), { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
  expect(files.map((entry) => relative(join(snapshot.dir, 'starter'), join(entry.parentPath, entry.name)).split(sep).join('/')).sort()).toEqual(
    ['README.md', 'app.vue', 'composables/useScenario.ts', 'eslint.config.js', 'nuxt.config.ts', 'package.json', 'pages/index.vue', 'tsconfig.json'],
  )
  for (const file of ['README.md', 'package.json', 'pages/index.vue']) expect(await readFile(join(snapshot.dir, 'starter', file), 'utf8'), file).toBe(await readFile(join(STARTER, file), 'utf8'))
})

test('a snapshot holds the data of every task, and nothing else of a task', async () => {
  const tasks = (await readdir(TASKS, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  expect(tasks).toContain('smoke')
  expect((await readdir(join(snapshot.dir, 'tasks'))).sort()).toEqual(tasks.sort())
  for (const task of tasks) {
    expect(await readdir(join(snapshot.dir, 'tasks', task))).toEqual(['data.ts'])
    expect(await readFile(join(snapshot.dir, 'tasks', task, 'data.ts'), 'utf8')).toBe(await readFile(join(TASKS, task, 'data.ts'), 'utf8'))
  }
})

test('no solution of a task is in a snapshot: not its reference, and not a screen kept beside it', async () => {
  // The tasks do have them, so that none is in the snapshot says something.
  expect(await readdir(join(TASKS, 'dataforbruk'))).toEqual(expect.arrayContaining(['reference', 'variants']))
  expect((await readdir(join(TASKS, 'dataforbruk', 'variants'))).sort()).toEqual(['raw', 'wrong-not-modal'])
  const files = await readdir(snapshot.dir, { recursive: true })
  expect(files.filter((file) => /(?:^|[/\\])(?:reference|variants)(?:[/\\]|$)/.test(file))).toEqual([])
  expect(files.filter((file) => file.endsWith('.vue') && !file.startsWith('starter'))).toEqual([])
  expect(files.filter((file) => /acceptance\.ts$|brief\.md$/.test(file))).toEqual([])
})

test('the lockfiles hold the starter\'s own packages and the tarballs, and the larger keeps everything of the smaller', async () => {
  const smaller = await readFile(join(snapshot.dir, 'locks/tokens+vue.yaml'), 'utf8')
  const larger = await readFile(join(snapshot.dir, 'locks/tokens+vue+agent.yaml'), 'utf8')
  expect(smaller).toContain('file:vendor/varde-vue-0.0.0.tgz')
  expect(smaller).not.toContain('varde-agent')
  expect(larger).toContain('file:vendor/varde-agent-0.0.0.tgz')
  const packagesOf = (lockfile: string) => new Set(lockfile.split('\n').filter((line) => /^ {2}\S.*:$/.test(line)))
  expect([...packagesOf(smaller)].filter((line) => !packagesOf(larger).has(line))).toEqual([])
})

test('each tarball is written in one way from the files pnpm packed: written again from what it holds it is the same bytes, and nothing in it says when or where', async () => {
  for (const tarball of Object.values(snapshot.tarballs)) {
    const bytes = await readFile(join(snapshot.dir, tarball))
    expect(writeTarball(readTarball(bytes)).equals(bytes), tarball).toBe(true)
    // The header of the gzip file: no time, and no operating system.
    expect([...bytes.subarray(0, 10)], tarball).toEqual([0x1f, 0x8b, 0x08, 0, 0, 0, 0, 0, 0, 0xff])
    const members = readTarball(bytes)
    expect(members.map((member) => member.path)).toEqual(members.map((member) => member.path).sort())
    for (const member of members) expect([0o644, 0o755], member.path).toContain(member.mode)
  }
})

test('a tarball is hashed as what it holds: the path, the mode and the bytes of each of its files', async () => {
  const { files } = JSON.parse(await readFile(join(snapshot.dir, 'snapshot.json'), 'utf8')) as { files: Record<string, string> }
  for (const tarball of Object.values(snapshot.tarballs)) expect(files[tarball], tarball).toBe(hashOfMembers(readTarball(await readFile(join(snapshot.dir, tarball)))))
})

test('the lockfiles of a snapshot are the committed ones, with the integrity of each tarball filled in and nothing else changed', async () => {
  for (const name of ['tokens+vue.yaml', 'tokens+vue+agent.yaml']) {
    const committed = await readFile(join(LOCKS, name), 'utf8')
    const filled = await readFile(join(snapshot.dir, 'locks', name), 'utf8')
    // A committed lockfile holds nothing of what the packages are as they are built today.
    expect(withoutIntegrity(committed), name).toBe(committed)
    expect(committed.split(NO_INTEGRITY).length - 1, name).toBe(name.includes('agent') ? 3 : 2)
    expect(withoutIntegrity(filled), name).toBe(committed)
    expect(filled, name).not.toContain(NO_INTEGRITY)
    for (const tarball of Object.values(snapshot.tarballs)) {
      if (!filled.includes(tarball)) continue
      const integrity = `sha512-${createHash('sha512').update(await readFile(join(snapshot.dir, tarball))).digest('base64')}`
      expect(filled, `${name}: ${tarball}`).toContain(`{integrity: ${integrity}, tarball: file:vendor/${tarball}}`)
    }
  }
})

test('the committed lockfiles are up to date: written again, with what the starter and the packages depend on now, they are what they are', async () => {
  const locksDir = join(root, 'locks-again')
  await cp(LOCKS, locksDir, { recursive: true })
  expect(await writeLockfiles({ locksDir })).toEqual(['tokens+vue.yaml', 'tokens+vue+agent.yaml', 'packages.json'])
  for (const name of ['tokens+vue.yaml', 'tokens+vue+agent.yaml', 'packages.json']) expect(await readFile(join(locksDir, name), 'utf8'), `${name} is stale: \`pnpm evals lock\` writes it again`).toBe(await readFile(join(LOCKS, name), 'utf8'))
})

test('a committed lockfile that does not fit what the starter depends on is an error, and no version is resolved in its place', async () => {
  // A starter that depends on one package less than the lockfiles were written for.
  const starter = join(root, 'starter-with-less')
  await cp(STARTER, starter, { recursive: true, filter: (source) => !/node_modules|\.nuxt|\.output/.test(source) })
  const manifest = JSON.parse(await readFile(join(starter, 'package.json'), 'utf8')) as { devDependencies: Record<string, string> }
  delete manifest.devDependencies['eslint-plugin-vue']
  await writeFile(join(starter, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)

  await expect(createSnapshot(join(root, 'of-stale-lockfiles'), { starterDir: starter })).rejects.toThrow(/is not the lockfile of a workspace as the starter and the packages of Varde are now: it does not fit what the starter depends on\. `pnpm evals lock` writes the lockfiles again/s)
})

test('a committed lockfile that was written for other packages of Varde than there are now is an error', async () => {
  // The lockfiles as they were written when a package depended on something more.
  const locksDir = join(root, 'locks-of-other-packages')
  await cp(LOCKS, locksDir, { recursive: true })
  const writtenFor = JSON.parse(await readFile(join(locksDir, 'packages.json'), 'utf8')) as Record<string, { dependencies: Record<string, string> }>
  expect(Object.keys(writtenFor)).toEqual(['tokens', 'vue', 'agent'])
  writtenFor.vue!.dependencies = { ...writtenFor.vue!.dependencies, 'noe-nytt': '^1.0.0' }
  await writeFile(join(locksDir, 'packages.json'), `${JSON.stringify(writtenFor, null, 2)}\n`)
  await expect(createSnapshot(join(root, 'of-other-packages'), { locksDir })).rejects.toThrow(/a package of Varde depends on something else, or is another version, than when it was written\. `pnpm evals lock`/)

  await expect(createSnapshot(join(root, 'of-no-lockfiles'), { locksDir: join(root, 'no-locks') })).rejects.toThrow(/tokens\+vue\.yaml is not the lockfile.*could not be read/s)

  // A lockfile in which something stands where the integrity of a tarball is to be filled in.
  const filledIn = join(root, 'locks-filled-in')
  await cp(LOCKS, filledIn, { recursive: true })
  await writeFile(join(filledIn, 'tokens+vue.yaml'), await readFile(join(snapshot.dir, 'locks/tokens+vue.yaml'), 'utf8'))
  await expect(createSnapshot(join(root, 'of-filled-in'), { locksDir: filledIn })).rejects.toThrow(/does not name the tarball varde-tokens-0\.0\.0\.tgz once, with nothing where its integrity is to be/)
})

test('packing the same packages again gives the same hash', async () => {
  const again = await createSnapshot(join(root, 'again'))
  expect(again.hash).toBe(snapshot.hash)
})

test('a snapshot is read back as it was made, from wherever its directory is now', async () => {
  expect(await readSnapshot(snapshot.dir)).toEqual(snapshot)
  const moved = join(root, 'moved')
  await cp(snapshot.dir, moved, { recursive: true })
  expect(await readSnapshot(moved)).toEqual({ ...snapshot, dir: moved })
  // What describes a snapshot does not say where it was made.
  expect(await readFile(join(moved, 'snapshot.json'), 'utf8')).not.toContain(root)
})

// The hash covers every file, so a snapshot is read only as it was made.
test.each([
  ['a tarball', 'varde-vue-0.0.0.tgz'],
  ['a file of the starter', 'starter/README.md'],
  ['the data of a task', 'tasks/smoke/data.ts'],
  ['a lockfile', 'locks/tokens+vue.yaml'],
])('a snapshot in which %s has been changed is not read', async (what, path) => {
  const changed = join(root, `changed-${what.replaceAll(' ', '-')}`)
  await cp(snapshot.dir, changed, { recursive: true })
  await appendFile(join(changed, path), 'x')
  await expect(readSnapshot(changed)).rejects.toThrow(`${path} has been changed`)
})

test('a snapshot that lacks a file, or has one more, is not read', async () => {
  const lacking = join(root, 'lacking')
  await cp(snapshot.dir, lacking, { recursive: true })
  await rm(join(lacking, 'locks/tokens+vue+agent.yaml'))
  await expect(readSnapshot(lacking)).rejects.toThrow('locks/tokens+vue+agent.yaml is missing')

  const more = join(root, 'more')
  await cp(snapshot.dir, more, { recursive: true })
  await writeFile(join(more, 'starter/AGENTS.md'), 'x')
  await expect(readSnapshot(more)).rejects.toThrow('starter/AGENTS.md has been added')
})

test('a snapshot of another starter, or of other tasks, has another hash', async () => {
  const starter = join(root, 'other-starter')
  await cp(STARTER, starter, { recursive: true, filter: (source) => !/node_modules|\.nuxt|\.output/.test(source) })
  await appendFile(join(starter, 'README.md'), '\nMer.\n')
  expect((await createSnapshot(join(root, 'of-other-starter'), { starterDir: starter })).hash).not.toBe(snapshot.hash)

  const tasks = join(root, 'other-tasks')
  await cp(TASKS, tasks, { recursive: true })
  await appendFile(join(tasks, 'smoke/data.ts'), '\n// Mer.\n')
  expect((await createSnapshot(join(root, 'of-other-tasks'), { tasksDir: tasks })).hash).not.toBe(snapshot.hash)
})

test('a directory without a snapshot is not read, and a directory that holds something is not packed into', async () => {
  await mkdir(join(root, 'empty'))
  await expect(readSnapshot(join(root, 'empty'))).rejects.toThrow(/snapshot\.json/)
  await mkdir(join(root, 'taken'))
  await writeFile(join(root, 'taken', 'notes.txt'), 'x')
  await expect(createSnapshot(join(root, 'taken'))).rejects.toThrow(/not empty/)
  expect(await readdir(join(root, 'taken'))).toEqual(['notes.txt'])
})

test('`evals snapshot --out` packs a snapshot and prints what it is', async () => {
  const out = join(root, 'from-cli')
  const { stdout } = await run('node', [CLI, 'snapshot', '--out', out])
  expect(JSON.parse(stdout)).toEqual({ ...snapshot, dir: out })
  expect(await readSnapshot(out)).toEqual({ ...snapshot, dir: out })
})

// The hash of a snapshot is what a round is tied to, so it says what the sources are and nothing
// of when or where they were built: every package is built again, and the snapshot packed from
// the new build is the same one. The tests of this package run one file at a time, and after the
// packages they pack (`package.json`), so nothing reads a `dist/` while it is written again.
test('a snapshot packed after every package is built again has the same hash, and the same files', async () => {
  await run('pnpm', ['build'], { cwd: REPOSITORY, maxBuffer: 64 * 1024 * 1024 })
  const rebuilt = await createSnapshot(join(root, 'rebuilt'))
  const filesOf = async (dir: string) => (JSON.parse(await readFile(join(dir, 'snapshot.json'), 'utf8')) as { files: Record<string, string> }).files
  expect(await filesOf(rebuilt.dir)).toEqual(await filesOf(snapshot.dir))
  expect(rebuilt.hash).toBe(snapshot.hash)
}, BUILD_TIMEOUT)

test('a command that does not exist, or one without what it needs, exits with 2 and the usage', async () => {
  for (const args of [['nonsense'], [], ['snapshot'], ['workspace', '--arm', 'baseline', '--task', 'x'], ['workspace', '--arm', 'other', '--task', 'x', '--out', join(root, 'never')]]) {
    const failure = await run('node', [CLI, ...args]).catch((error: unknown) => error as { code: number; stderr: string })
    expect(failure).toMatchObject({ code: 2 })
    expect((failure as { stderr: string }).stderr).toContain('Usage: pnpm evals <command>')
  }
  expect(await readdir(root)).not.toContain('never')
})
