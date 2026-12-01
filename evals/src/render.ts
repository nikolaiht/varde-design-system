import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { ARMS } from './arms.ts'
import type { ArmId } from './arms.ts'
import { fillStore, readSnapshot } from './snapshot.ts'
import type { Snapshot } from './snapshot.ts'
import { parseManifest, parseRunRecord, parseRunScore, runDir, STORED } from './store.ts'
import { createWorkspace, workspaceEnv } from './workspace.ts'

// The screens of a stored round, written as static files a site can show: for every run that
// built when it was scored, the application with the run's files, generated to be served from a
// path of its own, `<base>runs/<round>/<task>/<arm>/<n>/`.
//
// A run is rendered the way it is scored. Its files are put into a workspace of their own, made
// from the snapshot of the round and installed offline, in a temporary directory outside the
// repository, and the build is run with the environment of a workspace, which has no key. What
// differs is the command, `nuxt generate`, which is `nuxt build` with every page written as a
// file, and two things the application is told: the path it is served from, and that it renders
// in the browser. Nothing is written to the round, and the starter is as the snapshot has it.
//
// Why in the browser. A page that `nuxt generate` renders on the server is rendered once, in the
// default scenario, and a browser takes that markup over as it is and does not render it again:
// `?scenario=` would change nothing in it. A page that renders in the browser reads the scenario
// from its address when it renders, as `useScenario` of the starter does. It also means that
// rendering never runs the script of a page an agent wrote: a browser does, in a frame.
//
// Rendering decides no score and is no part of what scores: it reads `score.json` to know which
// runs built, and writes outside the round.

/** The file in the directory of a rendered run that says what it was rendered from. A site reads it to know that the run has a screen to show. */
export const RENDERED = 'render.json'

/** What `render.json` holds. */
export interface Rendered {
  /** The hash of what the files were rendered from: see `renderHash`. */
  hash: string
  /** The path the application was told it is served from. */
  base: string
  /** The page of the task, from `base`: the address a frame is given, with `?scenario=` after it. */
  page: string
}

/**
 * A change to how a run is rendered that the hash would not see by itself is a new number here,
 * so that what was rendered before is rendered again.
 */
const RENDER_VERSION = 2

export interface RenderRoundOptions {
  /** The directory the round is stored in. */
  dir: string
  /** The directory the rounds are rendered into: this round goes to `<out>/<round>/<task>/<arm>/<n>/`. */
  out: string
  /** The path the site is served from, with a slash at both ends. `/` without it. */
  base?: string
  /** Told about each run as it is done with. */
  onRun?: (run: RenderedRun) => void
}

export interface RenderedRun {
  task: string
  arm: ArmId
  n: number
  /**
   * `rendered`: built now. `cached`: what is there was rendered from the same files, and is left.
   * `skipped`: the run has no build to show, and `why` says which of the reasons. `failed`: the
   * run built when it was scored and could not be generated now, and `why` holds what was said.
   */
  status: 'rendered' | 'cached' | 'skipped' | 'failed'
  why?: string
}

/** How a command ended, with what it wrote. */
interface Ended {
  code: number | null
  output: string
}

/** Runs a command in a workspace, with the environment of a workspace and what is added to it, and waits for it to end. */
function runIn(dir: string, command: string, args: string[], env: Record<string, string>): Promise<Ended> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: dir, env: { ...workspaceEnv(), ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (output += chunk))
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (output += chunk))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, output }))
  })
}

const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Every file under a directory, as paths from it with forward slashes, in order. None when the directory is not there. */
async function filesIn(dir: string, prefix = ''): Promise<string[]> {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  const files: string[] = []
  for (const entry of entries.sort((a, b) => inOrder(a.name, b.name))) {
    if (entry.isDirectory()) files.push(...(await filesIn(join(dir, entry.name), `${prefix}${entry.name}/`)))
    else files.push(`${prefix}${entry.name}`)
  }
  return files
}

/**
 * The hash a rendered run is kept under: of every file the run wrote, by its path and its bytes,
 * of the snapshot the workspace is made from, and of the path the application is served from. A
 * run with the same hash would be rendered to the same screen, and is not rendered again.
 */
export async function renderHash(files: string, snapshotHash: string, base: string): Promise<string> {
  const hash = createHash('sha256')
  hash.update(`${RENDER_VERSION}\0${snapshotHash}\0${base}\0`)
  for (const path of await filesIn(files)) {
    hash.update(`${path}\0`)
    hash.update(await readFile(join(files, path)))
    hash.update('\0')
  }
  return hash.digest('hex')
}

async function textOf(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

/** What is rendered in a directory already, or `undefined` when nothing whole is. */
async function renderedIn(dir: string): Promise<Rendered | undefined> {
  const text = await textOf(join(dir, RENDERED))
  if (text === undefined) return undefined
  try {
    return JSON.parse(text) as Rendered
  } catch {
    return undefined
  }
}

/** Why a stored run has no build to show, or `undefined` when it has one. */
async function whyNot(dir: string): Promise<string | undefined> {
  const record = await textOf(join(dir, STORED.run))
  if (record === undefined) return 'The run is not stored.'
  const { outcome } = parseRunRecord(record)
  if (outcome !== 'completed' && outcome !== 'capped') return `The run ended as \`${outcome}\`, and left nothing to build.`
  const score = await textOf(join(dir, STORED.score))
  if (score === undefined) return 'The run has no score, so it is not known whether it builds.'
  const { status } = parseRunScore(score).checks.build
  return status === 'pass' ? undefined : status === 'fail' ? 'The run did not build when it was scored.' : 'The build of the run was not tried when it was scored: the page was not written.'
}

/** The last lines of what a command wrote, which is where it says what went wrong. */
const lastLines = (text: string, lines = 30): string => text.trimEnd().split('\n').slice(-lines).join('\n')

/** The directory, beside the workspace, of the configuration that is laid under the one of the starter. */
const LAYER = 'layer'

/**
 * What the application is told on top of what the starter says: to render in the browser. It is
 * a layer, given with `--extends`, so the configuration of the starter is not touched, and wins
 * where it says something. The starter says nothing of this. With it, no page is rendered on the
 * server, and no link in a page is followed to find more pages: a screen links to screens of the
 * application that the starter does not have.
 */
const LAYER_CONFIG = 'export default defineNuxtConfig({ ssr: false })\n'

/**
 * Generates one run into `to`, which is made whole or not at all: the workspace is made and built
 * in a temporary directory, what it wrote is copied beside `to`, and moved into place at the end.
 * Gives what went wrong, or `undefined` when nothing did.
 */
async function generate(run: { task: string; files: string }, snapshot: Snapshot, rendered: Rendered, to: string): Promise<string | undefined> {
  const work = await mkdtemp(join(tmpdir(), 'varde-evals-render-'))
  const staged = `${to}.rendering`
  try {
    const { dir } = await createWorkspace({ dir: join(work, 'workspace'), snapshot, arm: 'scoring', task: run.task, files: run.files })
    await mkdir(join(work, LAYER))
    await writeFile(join(work, LAYER, 'nuxt.config.ts'), LAYER_CONFIG)
    // `NUXT_APP_BASE_URL` is what `app.baseURL` is read from when the configuration does not set it, and the starter does not.
    const ended = await runIn(dir, 'pnpm', ['exec', 'nuxt', 'generate', '--cwd', '.', '--extends', `../${LAYER}`], { NUXT_APP_BASE_URL: rendered.base })
    if (ended.code !== 0) return `\`nuxt generate\` ended with the exit code ${ended.code}:\n${lastLines(ended.output)}`

    const built = join(dir, '.output', 'public')
    if ((await textOf(join(built, rendered.page, 'index.html'))) === undefined) return `\`nuxt generate\` wrote no page for the task, \`${rendered.page}index.html\`.`

    await rm(staged, { recursive: true, force: true })
    await mkdir(dirname(staged), { recursive: true })
    await cp(built, staged, { recursive: true })
    await writeFile(join(staged, RENDERED), `${JSON.stringify(rendered, null, 2)}\n`)
    await rm(to, { recursive: true, force: true })
    await rename(staged, to)
    return undefined
  } finally {
    await rm(staged, { recursive: true, force: true })
    await rm(work, { recursive: true, force: true })
  }
}

/**
 * Renders every run of a stored round that has a build to show, one after the other, and takes
 * away what was rendered of a run that has none. A run that was rendered from the same files, the
 * same snapshot and for the same path is left as it is.
 */
export async function renderRound(options: RenderRoundOptions): Promise<RenderedRun[]> {
  const base = options.base ?? '/'
  if (!base.startsWith('/') || !base.endsWith('/')) throw new Error(`The base "${base}" is not a path with a slash at both ends.`)
  const text = await textOf(join(options.dir, STORED.manifest))
  if (text === undefined) throw new Error(`${options.dir} holds no round: its manifest could not be read.`)
  const manifest = parseManifest(text)

  let snapshot: Snapshot | undefined
  const snapshotOnce = async (): Promise<Snapshot> => {
    if (snapshot === undefined) {
      snapshot = await readSnapshot(join(options.dir, STORED.snapshot))
      // Once, before any workspace: after it each is installed offline.
      await fillStore(snapshot)
    }
    return snapshot
  }

  const done: RenderedRun[] = []
  const tell = (run: RenderedRun): void => {
    done.push(run)
    options.onRun?.(run)
  }

  for (const task of manifest.tasks) {
    for (const arm of Object.values(ARMS)) {
      for (let n = 1; n <= manifest.runsPerCell; n++) {
        const stored = runDir(options.dir, task, arm.id, n)
        const to = runDir(join(options.out, manifest.round), task, arm.id, n)
        const name = { task, arm: arm.id, n }

        const why = await whyNot(stored)
        if (why !== undefined) {
          await rm(to, { recursive: true, force: true })
          tell({ ...name, status: 'skipped', why })
          continue
        }

        const files = join(stored, STORED.files)
        const appBase = `${base}runs/${manifest.round}/${task}/${arm.id}/${n}/`
        const rendered: Rendered = { hash: await renderHash(files, manifest.snapshotHash, appBase), base: appBase, page: `${task}/` }
        if ((await renderedIn(to))?.hash === rendered.hash) {
          tell({ ...name, status: 'cached' })
          continue
        }

        const failed = await generate({ task, files }, await snapshotOnce(), rendered, to)
        if (failed !== undefined) await rm(to, { recursive: true, force: true })
        tell(failed === undefined ? { ...name, status: 'rendered' } : { ...name, status: 'failed', why: failed })
      }
    }
  }
  return done
}
