import { execFile } from 'node:child_process'
import { accessSync, constants, realpathSync, statSync } from 'node:fs'
import { cp, lstat, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { promisify } from 'node:util'

// The environment a session is started with, which every command of an agent starts with too. It
// is built from nothing: the variables below, the same in both arms, and nothing else of the
// process that starts the round. Each is there for the reason beside it.

/** Every variable of a run, with why it is there. A variable that is not here is not set. */
export const RUN_ENV = {
  PATH: 'Where commands are found. It is put together here and not taken from whoever starts the round: the `bin` of the Node installation that runs the round, where `node`, `npm` and `npx` are, the directory `pnpm` is in when that is another, and the directories of the system. A directory of the one who starts the round has no place in a run, and one that is reached through a link in what a command may not read stops Node from finding any command at all: it gives up its search of the `PATH` there.',
  HOME: 'A directory made for the run, new and empty, so that no setting, credential or cache of the one who runs the round is there to be read.',
  TMPDIR: 'A directory made for the run, new and empty, for what a command writes and throws away. It is one of the three places a command of a run may write, with the workspace and `HOME`: `npm` and `npx` keep a log under `HOME`, and Node and the tools it runs put temporary files here.',
  CLAUDE_CONFIG_DIR: 'Where Claude Code keeps its own files: a directory made for the run, new and empty, so that no setting, instruction, plugin or memory is loaded.',
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: '`1`: Claude Code remembers nothing from one run to the next.',
  ANTHROPIC_API_KEY: 'The key the session calls the API with.',
  COREPACK_HOME: 'Where corepack looks for a package manager it has unpacked already. On a machine where `pnpm` is the shim of corepack, the pnpm of the starter is put there before the round, so that no run fetches it.',
  COREPACK_ENABLE_NETWORK: '`0`: corepack fetches nothing, whatever it lacks.',
  npm_config_update_notifier: '`false`: `npm run` does not ask the registry whether there is a newer npm.',
} as const

export type RunEnv = Record<keyof typeof RUN_ENV, string>

/** Where the system keeps its commands: `sh`, which every script is run by, among them. */
const SYSTEM_PATH = ['/usr/bin', '/bin', '/usr/sbin', '/sbin']

/** A path as the file system resolves it, or as it is written when it is not there. */
function resolved(path: string): string {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/** The file a command of this name is, as the process that starts the round finds it on its `PATH`, or `undefined` when it finds none. */
function found(command: string): string | undefined {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (dir === '') continue
    const file = join(dir, command)
    try {
      accessSync(file, constants.X_OK)
      if (statSync(file).isFile()) return file
    } catch {
      // Not in this directory.
    }
  }
  return undefined
}

/**
 * What a run is given of this machine to run its commands with.
 *
 * `path`: the directories of the `PATH` of a run, each as the file system resolves it, so that
 * none is reached through a link: the `bin` of the Node installation that runs this, the
 * directory `pnpm` is found in when that is another, and the directories of the system.
 *
 * `read`: what a command has to be able to read of that, where it may be in a directory that is
 * otherwise kept from it, as the home directory is: the Node installation, the directory `pnpm`
 * is in, and, where `pnpm` there is a link to a file of a package, that package.
 */
export function toolsOfARun(): { path: string[]; read: string[] } {
  const bin = resolved(dirname(process.execPath))
  const node = dirname(bin)
  const pnpm = found('pnpm')
  const pnpmDir = pnpm === undefined ? undefined : resolved(dirname(pnpm))
  const tools = pnpmDir === undefined || pnpmDir === bin ? [bin] : [bin, pnpmDir]
  // `…/node_modules/pnpm/bin/pnpm.cjs` is in the package two directories up.
  const real = pnpm === undefined ? undefined : resolved(pnpm)
  const pnpmPackage = real === undefined || real.startsWith(`${node}/`) || dirname(real) === pnpmDir ? [] : [dirname(dirname(real))]
  return { path: [...new Set([...tools, ...SYSTEM_PATH])], read: [...new Set([node, ...tools.slice(1), ...pnpmPackage])] }
}

/**
 * The environment of one run: where commands are found, the key, where the pnpm of the starter
 * is, and a home, a temporary directory and a configuration directory that are made in `dir`,
 * new and empty.
 */
export async function createRunEnv(options: { dir: string; key: string; corepackHome: string }): Promise<RunEnv> {
  const [home, tmp, config] = [join(options.dir, 'home'), join(options.dir, 'tmp'), join(options.dir, 'config')]
  await mkdir(home)
  await mkdir(tmp)
  await mkdir(config)
  return {
    PATH: toolsOfARun().path.join(delimiter),
    HOME: home,
    TMPDIR: tmp,
    CLAUDE_CONFIG_DIR: config,
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    ANTHROPIC_API_KEY: options.key,
    COREPACK_HOME: options.corepackHome,
    COREPACK_ENABLE_NETWORK: '0',
    npm_config_update_notifier: 'false',
  }
}

/**
 * The directory every run, and every session of a preflight, is made in, each in a directory of
 * its own. They have one parent so that a command of a run can be kept from reading all of it
 * but its own part: the workspace of the run beside it is of the other arm.
 */
export const RUNS: string = join(tmpdir(), 'varde-evals-runs')

/** Makes a new directory for one run, in `RUNS`, with a name that begins as given. */
export async function runDirectory(prefix: string): Promise<string> {
  await mkdir(RUNS, { recursive: true })
  return mkdtemp(join(RUNS, prefix))
}

const run = promisify(execFile)

/** The package manager a manifest names, as `<name>@<version>`: `pnpm@10.30.3`. */
async function packageManagerOf(manifest: string): Promise<{ name: string; version: string }> {
  const { packageManager = '' } = JSON.parse(await readFile(manifest, 'utf8')) as { packageManager?: string }
  const [, name, version] = /^([a-z]+)@(\d+\.\d+\.\d+)$/.exec(packageManager) ?? []
  if (name === undefined || version === undefined) throw new Error(`${manifest} names no package manager with an exact version, so no run could be given one: its \`packageManager\` is "${packageManager}".`)
  return { name, version }
}

/**
 * Where corepack keeps what it has unpacked on this machine, as corepack itself finds it:
 * `COREPACK_HOME`, or `node/corepack` under `XDG_CACHE_HOME`, or under `.cache` in the home directory.
 */
function corepackHomeOfThisMachine(): string {
  return process.env.COREPACK_HOME ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'node', 'corepack')
}

/**
 * Makes a `COREPACK_HOME` for the runs of a round, in a new directory, and gives the directory.
 *
 * A run has an empty home, so where `pnpm` is the shim of corepack the first `pnpm` command of a
 * run would find no pnpm unpacked and fetch one from the registry. The pnpm the starter names,
 * which this machine has unpacked already, is copied to where corepack looks first, and corepack
 * is told to fetch nothing. Then `pnpm --version` is run as a run would run it, with no network
 * for corepack, and has to answer the version the starter names: otherwise no run is started.
 * Where `pnpm` is pnpm itself, there is nothing to copy, and the same question is asked.
 */
export async function preparePnpm(starterManifest: string): Promise<string> {
  const { name, version } = await packageManagerOf(starterManifest)
  const dir = await mkdtemp(join(tmpdir(), 'varde-evals-corepack-'))
  try {
    const unpacked = join(corepackHomeOfThisMachine(), 'v1', name, version)
    const there = await lstat(unpacked).then(
      () => true,
      () => false,
    )
    if (there) await cp(unpacked, join(dir, 'v1', name, version), { recursive: true })

    const scratch = await mkdtemp(join(tmpdir(), 'varde-evals-pnpm-check-'))
    try {
      await writeFile(join(scratch, 'package.json'), `${JSON.stringify({ name: 'check', private: true, packageManager: `${name}@${version}` })}\n`)
      const env = await createRunEnv({ dir: scratch, key: '', corepackHome: dir })
      const answered = await run(name, ['--version'], { cwd: scratch, env }).then(
        ({ stdout }) => stdout.trim(),
        (error: { stdout?: string; stderr?: string; message: string }) => `${error.stdout ?? ''}${error.stderr ?? ''}`.trim() || error.message,
      )
      // pnpm itself, at another version than the starter names, fetches the named one into its home and then answers rightly: a run could not.
      // What it fetches it keeps under its home. The temporary directory is not looked at: Node keeps compiled code there.
      const fetched = await readdir(env.HOME)
      if (answered === version && fetched.length > 0)
        throw new Error(`\`${name} --version\` answered ${version} in the environment of a run only after it had written to the home of the run (${fetched.join(', ')}): it fetched something, which a run cannot do, so no run was started.`)
      if (answered !== version)
        throw new Error(
          `\`${name} --version\` did not answer ${version} in the environment of a run, where nothing is fetched, so no run was started. ${there ? '' : `No ${name} ${version} is unpacked in ${corepackHomeOfThisMachine()}. `}It answered:\n${answered}`,
        )
    } finally {
      await rm(scratch, { recursive: true, force: true })
    }
    return dir
  } catch (error) {
    await rm(dir, { recursive: true, force: true })
    throw error
  }
}
