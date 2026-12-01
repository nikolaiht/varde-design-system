import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { ARMS } from './arms.ts'
import { hashOfMembers, readTarball, writeTarball } from './tarball.ts'

// A snapshot: everything a workspace is made from, in one directory. The three packages of Varde
// as they would be published, the starter application, the data of every task, and a lockfile
// for each set of packages a workspace installs. A round of runs and the scoring of that round,
// whenever it is done, use the same snapshot, so a run is scored against what it ran with
// whatever the repository holds by then. Nothing is written into a snapshot after it is made.
//
// A snapshot is a function of the files it is made from. Each tarball is written again from the
// files pnpm packed into it, in one way only (`tarball.ts`), and is hashed as what it holds. The
// versions of everything the starter depends on are the ones of the lockfiles that are committed
// in `evals/locks`: nothing is resolved when a snapshot is made, so the day it is made on and
// what the registry has by then decide nothing.

export interface Snapshot {
  /** The directory the snapshot is in. */
  dir: string
  /** The file name of each tarball, in `dir`. */
  tarballs: { tokens: string; vue: string; agent: string }
  /** The version of each package, by its name. */
  versions: Record<string, string>
  /** SHA-256, as hexadecimal, of everything in the snapshot: what each tarball holds, the starter, the data of the tasks and the lockfiles. */
  hash: string
}

export type PackageKey = keyof Snapshot['tarballs']

export interface SnapshotOptions {
  /** The application a workspace starts as. The starter of the repository, unless it is given. */
  starterDir?: string
  /** Where the tasks are, each in a directory named by its id. The tasks of the repository, unless it is given. */
  tasksDir?: string
  /** Where the committed lockfiles are. `evals/locks`, unless it is given. */
  locksDir?: string
}

const PACKAGES = fileURLToPath(new URL('../../packages', import.meta.url))
const STARTER = fileURLToPath(new URL('../starter', import.meta.url))
const TASKS = fileURLToPath(new URL('../tasks', import.meta.url))
/** The lockfiles workspaces install from, one for each set of packages: committed, and written by `pnpm evals lock`. */
export const LOCKS: string = fileURLToPath(new URL('../locks', import.meta.url))

/** The packages, in the order they are packed, hashed and named in. */
const KEYS: PackageKey[] = ['tokens', 'vue', 'agent']

/** What describes a snapshot, in its directory: everything but where the directory is. */
const DESCRIPTION = 'snapshot.json'
/** In a snapshot: the starter, the data of each task as `<id>/data.ts`, and the lockfiles. */
const STARTER_DIR = 'starter'
const TASKS_DIR = 'tasks'
const LOCKS_DIR = 'locks'

const MANIFEST = 'package.json'
const LOCKFILE = 'pnpm-lock.yaml'
/** Where a workspace keeps the tarballs it installs from, and its `package.json` points. */
export const VENDOR = 'vendor'

/** What the starter may hold when someone has installed or built it where it is, or looked at it in a file manager. None of it is the starter. */
export const NOT_THE_STARTER: string[] = ['node_modules', '.nuxt', '.output', '.DS_Store']

/** Where each package goes in `package.json`, as its own README says to install it. */
const SECTION = { tokens: 'dependencies', vue: 'dependencies', agent: 'devDependencies' } as const

const run = promisify(execFile)
const MAX_OUTPUT = 64 * 1024 * 1024

/** What `snapshot.json` holds: the description, and the SHA-256 of every other file of the snapshot by its path, a tarball as what it holds. */
interface Described extends Omit<Snapshot, 'dir'> {
  files: Record<string, string>
}

const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** The packages in the order of `KEYS`, each once. */
const ordered = (packages: readonly PackageKey[]): PackageKey[] => KEYS.filter((key) => packages.includes(key))

/**
 * The variables of this process that a command gets when it is run for a workspace: what a shell
 * has, and nothing that the command which started this process added. A test runner and a package
 * script set `NODE_ENV` and a good many variables of their own, and an install or a build that
 * saw them would not be the one a developer of the application gets.
 */
const PASSED_ON = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'CI', 'PNPM_HOME', 'NODE_EXTRA_CA_CERTS']
const PASSED_ON_PATTERN = /^(?:XDG_|COREPACK_|(?:https?|no)_proxy$)/i

export function workspaceEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => PASSED_ON.includes(name) || PASSED_ON_PATTERN.test(name)))
}

/** Runs pnpm in a directory, with the environment of a workspace. When it fails, the error holds everything it said. */
export async function pnpm(cwd: string, args: string[]): Promise<void> {
  try {
    await run('pnpm', args, { cwd, env: workspaceEnv(), maxBuffer: MAX_OUTPUT })
  } catch (error) {
    const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string }
    throw new Error(`\`pnpm ${args.join(' ')}\` failed in ${cwd}:\n${stdout}${stderr}`, { cause: error })
  }
}

/**
 * The hash of a tarball of a snapshot: of what it holds. A tarball of a snapshot is written in
 * one way, so what it holds says what its bytes are. One that is not written that way, or cannot
 * be read at all, was not put there when the snapshot was made, and has a hash no tarball that was has.
 */
function hashOfTarball(bytes: Buffer): string {
  const asItIs = (): string => createHash('sha256').update('not a tarball of a snapshot\0').update(bytes).digest('hex')
  try {
    const members = readTarball(bytes)
    return writeTarball(members).equals(bytes) ? hashOfMembers(members) : asItIs()
  } catch {
    return asItIs()
  }
}

/**
 * SHA-256 of every file under a directory but the description, by its path from the directory
 * with forward slashes. A tarball is hashed as what it holds, the path, the mode and the bytes of
 * each of its files, and not as the compressed file it is.
 */
async function hashesOf(dir: string): Promise<Record<string, string>> {
  const hashes: [string, string][] = []
  const add = async (directory: string, prefix: string): Promise<void> => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const name = `${prefix}${entry.name}`
      if (entry.isDirectory()) await add(join(directory, entry.name), `${name}/`)
      else if (name === DESCRIPTION) continue
      else if (prefix === '' && name.endsWith('.tgz')) hashes.push([name, hashOfTarball(await readFile(join(directory, entry.name)))])
      else hashes.push([name, createHash('sha256').update(await readFile(join(directory, entry.name))).digest('hex')])
    }
  }
  await add(dir, '')
  return Object.fromEntries(hashes.sort(([a], [b]) => inOrder(a, b)))
}

/** The hash of a snapshot: of the path and the hash of each of its files, in the order of the paths. */
function hashOf(files: Record<string, string>): string {
  const hash = createHash('sha256')
  for (const [path, digest] of Object.entries(files).sort(([a], [b]) => inOrder(a, b))) hash.update(`${path}\0${digest}\0`)
  return hash.digest('hex')
}

/**
 * Packs one package into `dir`: the name of the tarball, and the name and the version of the
 * package. pnpm decides which files are packed and what the manifest among them says. The tarball
 * it writes is then written again from those files, so its bytes say nothing of the machine.
 */
async function pack(key: PackageKey, dir: string): Promise<{ tarball: string; name: string; version: string }> {
  const { stdout } = await run('pnpm', ['pack', '--pack-destination', dir, '--json'], { cwd: join(PACKAGES, key), env: workspaceEnv(), maxBuffer: MAX_OUTPUT })
  const packed = JSON.parse(stdout) as { name: string; version: string; filename: string; files: { path: string }[] }
  if (!packed.files.some((file) => file.path.startsWith('dist/')))
    throw new Error(`${packed.name} has not been built, so it was packed without its \`dist\`. Run \`pnpm build\` at the root of the repository first.`)
  const tarball = basename(packed.filename)
  await writeFile(join(dir, tarball), writeTarball(readTarball(await readFile(join(dir, tarball)))))
  return { tarball, name: packed.name, version: packed.version }
}

/** Copies the data of every task that has any: `<id>/data.ts` under `from` to the same path under `to`. */
async function copyTaskData(from: string, to: string): Promise<void> {
  await mkdir(to)
  const entries = await readdir(from, { withFileTypes: true })
  for (const entry of entries.filter((entry) => entry.isDirectory()).sort((a, b) => inOrder(a.name, b.name))) {
    let data: Buffer
    try {
      data = await readFile(join(from, entry.name, 'data.ts'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
      throw error
    }
    await mkdir(join(to, entry.name))
    await writeFile(join(to, entry.name, 'data.ts'), data)
  }
}

/** The file a snapshot keeps the lockfile of a set of packages in, from the snapshot. */
function lockfileNameOf(packages: readonly PackageKey[]): string {
  return `${LOCKS_DIR}/${ordered(packages).join('+')}.yaml`
}

/** The `package.json` of a workspace with these packages: the starter's, with each package added as the tarball the workspace has a copy of. */
export async function manifestFor(snapshot: Pick<Snapshot, 'dir' | 'tarballs'>, packages: readonly PackageKey[]): Promise<string> {
  const manifest = JSON.parse(await readFile(join(snapshot.dir, STARTER_DIR, MANIFEST), 'utf8')) as Record<string, unknown> & Record<'dependencies' | 'devDependencies', Record<string, string>>
  for (const key of ordered(packages)) {
    const section = { ...manifest[SECTION[key]], [`@varde/${key}`]: `file:${VENDOR}/${snapshot.tarballs[key]}` }
    manifest[SECTION[key]] = Object.fromEntries(Object.entries(section).sort(([a], [b]) => inOrder(a, b)))
  }
  return `${JSON.stringify(manifest, null, 2)}\n`
}

/** Copies the tarballs of these packages into `vendor/` of a directory. */
export async function copyTarballs(snapshot: Pick<Snapshot, 'dir' | 'tarballs'>, packages: readonly PackageKey[], dir: string): Promise<void> {
  await mkdir(join(dir, VENDOR))
  for (const key of ordered(packages)) await copyFile(join(snapshot.dir, snapshot.tarballs[key]), join(dir, VENDOR, snapshot.tarballs[key]))
}

/**
 * In a committed lockfile, what stands where the integrity of a tarball of Varde is. A committed
 * lockfile holds the version of everything the starter depends on, and nothing of what the
 * packages of Varde hold as they are built today: that is filled in when a snapshot is made.
 */
export const NO_INTEGRITY: string = `sha512-${Buffer.alloc(64).toString('base64')}`

const INTEGRITY_OF_A_TARBALL = /integrity: sha512-[A-Za-z0-9+/=]+(?=, tarball: file:)/g

/** A lockfile as it is committed: with nothing where the integrity of each tarball of Varde is. */
export function withoutIntegrity(lockfile: string): string {
  return lockfile.replaceAll(INTEGRITY_OF_A_TARBALL, `integrity: ${NO_INTEGRITY}`)
}

/** Every set of packages a workspace installs, by the name of its lockfile: what each arm has, and all three for scoring. The smallest first. */
function lockfileSets(): Map<string, PackageKey[]> {
  return new Map([...Object.values(ARMS).map((arm) => ordered(arm.packages)), KEYS].sort((a, b) => a.length - b.length).map((packages) => [lockfileNameOf(packages), packages]))
}

/** A directory that is made for one thing and removed again: a manifest and the tarballs of these packages, and what is done there. */
async function inScratch<T>(snapshot: Pick<Snapshot, 'dir' | 'tarballs'>, packages: readonly PackageKey[], lockfile: string | undefined, work: (scratch: string) => Promise<T>): Promise<T> {
  const scratch = await mkdtemp(join(tmpdir(), 'varde-evals-lockfile-'))
  try {
    await writeFile(join(scratch, MANIFEST), await manifestFor(snapshot, packages))
    await copyTarballs(snapshot, packages, scratch)
    if (lockfile !== undefined) await writeFile(join(scratch, LOCKFILE), lockfile)
    return await work(scratch)
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}

/**
 * Resolves the versions of everything a workspace with these packages installs, and gives the
 * lockfile. With `onTopOf`, what that lockfile has resolved is kept. This asks the registry for
 * what the store of pnpm lacks, and is done by `pnpm evals lock` only, never when a snapshot is made.
 */
async function resolveLockfile(snapshot: Pick<Snapshot, 'dir' | 'tarballs'>, packages: readonly PackageKey[], onTopOf?: string): Promise<string> {
  return inScratch(snapshot, packages, onTopOf, async (scratch) => {
    // Resolved and not installed. `--no-frozen-lockfile` because pnpm refuses to write a lockfile in CI otherwise.
    await pnpm(scratch, ['install', '--lockfile-only', '--no-frozen-lockfile', '--prefer-offline', '--ignore-workspace'])
    return readFile(join(scratch, LOCKFILE), 'utf8')
  })
}

/** The file, beside the committed lockfiles, that says what the packages of Varde depended on when the lockfiles were written. */
const WRITTEN_FOR = 'packages.json'

/** What a lockfile records of a package beside where it is: what it depends on, in each way a package can, and what it is run with. */
type Depends = Record<'name' | 'version' | 'dependencies' | 'optionalDependencies' | 'peerDependencies' | 'peerDependenciesMeta' | 'engines' | 'bin', unknown>

/**
 * What each of these packages depends on, as the manifest in its tarball says, as the text
 * `packages.json` holds. A lockfile is resolved from this, and from the manifest of the starter.
 */
async function dependsOf(snapshot: Pick<Snapshot, 'dir' | 'tarballs'>): Promise<string> {
  const depends: Record<string, Depends> = {}
  for (const key of KEYS) {
    const manifest = readTarball(await readFile(join(snapshot.dir, snapshot.tarballs[key]))).find((member) => member.path === 'package/package.json')
    if (manifest === undefined) throw new Error(`${snapshot.tarballs[key]} holds no \`package/package.json\`.`)
    const { name, version, dependencies = {}, optionalDependencies = {}, peerDependencies = {}, peerDependenciesMeta = {}, engines = {}, bin = {} } = JSON.parse(manifest.bytes.toString('utf8')) as Partial<Depends>
    depends[key] = { name, version, dependencies, optionalDependencies, peerDependencies, peerDependenciesMeta, engines, bin }
  }
  return `${JSON.stringify(depends, null, 2)}\n`
}

/**
 * The lockfile a workspace with these packages installs from: the committed one, with the
 * integrity of each tarball as it is in this snapshot, and nothing else changed. No version is
 * resolved, and pnpm is not asked: the integrity of a tarball is the SHA-512 of its bytes.
 *
 * A committed lockfile was written for what the packages of Varde depended on then, which is
 * committed beside it. When a package depends on something else now, the lockfile is stale, and
 * that is an error. So is a lockfile that does not name the tarballs of this snapshot. A
 * lockfile that does not fit the manifest of the starter is found out by pnpm, when the store is
 * filled: see `fillStore`.
 */
async function lockfileFromCommitted(snapshot: Pick<Snapshot, 'dir' | 'tarballs'>, packages: readonly PackageKey[], locksDir: string): Promise<string> {
  const file = join(locksDir, basename(lockfileNameOf(packages)))
  const stale = (why: string, cause?: unknown): Error => new Error(staleLockfile(file, why), { cause })

  let committed: string
  let writtenFor: string
  try {
    committed = await readFile(file, 'utf8')
    writtenFor = await readFile(join(locksDir, WRITTEN_FOR), 'utf8')
  } catch (error) {
    throw stale('it, or the `packages.json` beside it, could not be read.', error)
  }
  if (writtenFor !== (await dependsOf(snapshot))) throw stale('a package of Varde depends on something else, or is another version, than when it was written.')

  let filled = committed
  for (const key of ordered(packages)) {
    const tarball = snapshot.tarballs[key]
    const unfilled = `{integrity: ${NO_INTEGRITY}, tarball: file:${VENDOR}/${tarball}}`
    if (filled.split(unfilled).length !== 2) throw stale(`it does not name the tarball ${tarball} once, with nothing where its integrity is to be.`)
    const integrity = `sha512-${createHash('sha512').update(await readFile(join(snapshot.dir, tarball))).digest('base64')}`
    filled = filled.replace(unfilled, `{integrity: ${integrity}, tarball: file:${VENDOR}/${tarball}}`)
  }
  if (filled.includes(NO_INTEGRITY)) throw stale('it names a tarball that a workspace with these packages does not have.')
  return filled
}

/** What is said of a committed lockfile that is not the lockfile of the packages as they are now. */
function staleLockfile(file: string, why: string): string {
  return `${file} is not the lockfile of a workspace as the starter and the packages of Varde are now: ${why} \`pnpm evals lock\` writes the lockfiles again, and they are committed.`
}

/** Packs the three packages (already built) into `dir`, and copies the starter there: what a lockfile is resolved for. */
async function packInto(dir: string, starterDir: string): Promise<Pick<Snapshot, 'dir' | 'tarballs' | 'versions'>> {
  // One at a time: three packings side by side gain nothing on a machine that is busy.
  const tokens = await pack('tokens', dir)
  const vue = await pack('vue', dir)
  const agent = await pack('agent', dir)
  await cp(starterDir, join(dir, STARTER_DIR), { recursive: true, filter: (source) => !NOT_THE_STARTER.includes(basename(source)) })
  return { dir, tarballs: { tokens: tokens.tarball, vue: vue.tarball, agent: agent.tarball }, versions: Object.fromEntries([tokens, vue, agent].map(({ name, version }) => [name, version])) }
}

/**
 * Writes the lockfiles workspaces install from into `evals/locks` (or `locksDir`), one for each
 * set of packages, and beside them what the packages of Varde depend on, which is what the
 * lockfiles were written for. It gives the names of the files. The versions a lockfile that is there has are kept, and
 * only what it lacks is resolved, which may ask the registry. What the baseline has is resolved
 * first and every larger set on top of it, so everything two sets share is the same version in
 * both. This is the only place versions are resolved. The packages are built first.
 */
export async function writeLockfiles(options: Pick<SnapshotOptions, 'starterDir' | 'locksDir'> = {}): Promise<string[]> {
  const locksDir = options.locksDir ?? LOCKS
  const dir = await mkdtemp(join(tmpdir(), 'varde-evals-lock-'))
  try {
    const packed = await packInto(dir, options.starterDir ?? STARTER)
    await mkdir(locksDir, { recursive: true })
    let shared: string | undefined
    const written: string[] = []
    for (const [name, packages] of lockfileSets()) {
      const file = join(locksDir, basename(name))
      const before = await readFile(file, 'utf8').catch(() => undefined)
      const resolved = await resolveLockfile(packed, packages, shared ?? before)
      shared ??= resolved
      await writeFile(file, withoutIntegrity(resolved))
      written.push(basename(name))
    }
    // What the lockfiles were written for, beside them.
    await writeFile(join(locksDir, WRITTEN_FOR), await dependsOf(packed))
    written.push(WRITTEN_FOR)
    return written
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/**
 * Makes a snapshot in `dir`, which is made if it is not there and must be empty if it is: packs
 * @varde/tokens, @varde/vue and @varde/agent (already built), copies the starter and the data of
 * every task, and takes the lockfile of each set of packages a workspace installs from the ones
 * that are committed. No version is resolved here, and a committed lockfile that does not fit is
 * an error. A package that has not been built is an error.
 *
 * The last thing it does is to fill the store of pnpm with every package the lockfiles name:
 * see `fillStore`. Every workspace made from the snapshot is then installed offline.
 */
export async function createSnapshot(dir: string, options: SnapshotOptions = {}): Promise<Snapshot> {
  await mkdir(dir, { recursive: true })
  if ((await readdir(dir)).length > 0) throw new Error(`${dir} is not empty, so no snapshot was packed into it.`)

  const { tarballs, versions } = await packInto(dir, options.starterDir ?? STARTER)
  await copyTaskData(options.tasksDir ?? TASKS, join(dir, TASKS_DIR))

  const lockfiles = new Map<string, string>()
  for (const [name, packages] of lockfileSets()) lockfiles.set(name, await lockfileFromCommitted({ dir, tarballs }, packages, options.locksDir ?? LOCKS))
  await mkdir(join(dir, LOCKS_DIR))
  for (const [name, lockfile] of lockfiles) await writeFile(join(dir, name), lockfile)

  const files = await hashesOf(dir)
  const described: Described = { tarballs, versions, hash: hashOf(files), files }
  await writeFile(join(dir, DESCRIPTION), `${JSON.stringify(described, null, 2)}\n`)
  const snapshot = { dir, tarballs, versions, hash: described.hash }
  await fillStore(snapshot)
  return snapshot
}

/**
 * Makes sure the store of pnpm on this machine has every package the lockfiles of a snapshot
 * name, by installing the largest set of packages once, in a directory that is removed again.
 * A package the store lacks is fetched, by the integrity the lockfile gives for it: this is the
 * one place where a registry may be asked, and nothing is resolved. After it, every workspace
 * of the snapshot is installed offline. It is done when a snapshot is made, and once before
 * workspaces are made from a snapshot that was made earlier or elsewhere: a round that is
 * scored again in CI, or continued.
 */
export async function fillStore(snapshot: Snapshot): Promise<void> {
  // The largest set has every package of the others. The lockfiles are written together, so one
  // that does not fit the manifest of the starter is refused here, by pnpm, whichever it is.
  const lockfile = await lockfileFor(snapshot, KEYS)
  try {
    await inScratch(snapshot, KEYS, lockfile, (scratch) => pnpm(scratch, ['install', '--frozen-lockfile', '--prefer-offline', '--ignore-workspace']))
  } catch (error) {
    const said = error instanceof Error ? error.message : String(error)
    if (!said.includes('ERR_PNPM_OUTDATED_LOCKFILE')) throw error
    throw new Error(`${staleLockfile(join(LOCKS, basename(lockfileNameOf(KEYS))), 'it does not fit what the starter depends on.')}\n${said}`, { cause: error })
  }
}

/**
 * The snapshot in `dir`. It is an error when there is none, and when a file of it is not the file
 * the snapshot was made with, is missing, or has been added since.
 */
export async function readSnapshot(dir: string): Promise<Snapshot> {
  const file = join(dir, DESCRIPTION)
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    throw new Error(`${dir} holds no snapshot: ${file} could not be read.`, { cause: error })
  }
  const { tarballs, versions, hash, files } = JSON.parse(text) as Described
  const found = await hashesOf(dir)
  const wrong = [
    ...Object.keys(files).filter((path) => found[path] === undefined).map((path) => `${path} is missing`),
    ...Object.keys(files).filter((path) => found[path] !== undefined && found[path] !== files[path]).map((path) => `${path} has been changed`),
    ...Object.keys(found).filter((path) => files[path] === undefined).map((path) => `${path} has been added`),
  ]
  if (wrong.length > 0 || hashOf(files) !== hash) throw new Error(`The snapshot in ${dir} is not the one ${file} describes: ${wrong.join(', ') || 'its hash is another'}.`)
  return { dir, tarballs, versions, hash }
}

/** The starter of a snapshot: the directory a workspace is a copy of. */
export function starterOf(snapshot: Snapshot): string {
  return join(snapshot.dir, STARTER_DIR)
}

/** The data of a task as the snapshot has it, or `undefined` when the task has none there. */
export async function taskDataOf(snapshot: Snapshot, task: string): Promise<string | undefined> {
  try {
    return await readFile(join(snapshot.dir, TASKS_DIR, task, 'data.ts'), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

/**
 * The lockfile a workspace with these packages installs from. It was put there when the snapshot
 * was made. A snapshot without it cannot give the workspace the versions a run had, so that is
 * an error, and nothing is resolved in its place.
 */
export async function lockfileFor(snapshot: Snapshot, packages: readonly PackageKey[]): Promise<string> {
  const name = lockfileNameOf(packages)
  try {
    return await readFile(join(snapshot.dir, name), 'utf8')
  } catch (error) {
    throw new Error(`The snapshot in ${snapshot.dir} has no lockfile for ${ordered(packages).map((key) => `@varde/${key}`).join(', ')}: ${name} could not be read. A snapshot is made whole by \`createSnapshot\`, and versions are not resolved again.`, {
      cause: error,
    })
  }
}
