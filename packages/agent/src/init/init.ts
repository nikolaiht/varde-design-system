import { mkdir, readFile, readlink, realpath, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { isInside } from '../inside.ts'
import { reasonOf } from '../registry/reason.ts'
import type { Registry } from '../registry/schema.ts'
import { agentsMd, MCP_SERVER_ENTRY, SECTION_END, SECTION_START, SKILL_MD } from './templates.ts'

// `varde init`: writes what a coding agent needs into an application, over whatever the
// application has already. Every file is read and what it is to hold is worked out before any file
// is written, so a file that cannot be added to stops the command with the application untouched.

/** The files that were written, and the files that already held what they were to hold, as paths from `cwd`. */
export interface InitResult {
  written: string[]
  unchanged: string[]
  /** What is left for whoever ran it to do or to know, a sentence each. */
  notes: string[]
}

/** A file of the application is not something `init` can add to. The message names the file and says why. */
export class InitError extends Error {}

const AGENTS_FILE = 'AGENTS.md'
const SKILL_FILE = '.claude/skills/build-varde-screen/SKILL.md'
const MCP_FILE = '.mcp.json'
const MANIFEST_FILE = 'package.json'

const CHECK_SCRIPT = { name: 'varde:check', command: 'varde check' }

/**
 * The files Claude Code reads in place of `AGENTS.md`, in a directory, in the order they are
 * looked for. With one of them in the working directory or in a directory above it, `AGENTS.md`
 * is not read unless one of them imports it: https://code.claude.com/docs/en/memory.
 */
const CLAUDE_FILES = ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md']

/** A path as it is written in what is said and in an import, with forward slashes. */
function slashed(path: string): string {
  return path.split(sep).join('/')
}

/**
 * Where a path leads when every link on the way is followed, also when nothing is there yet: a
 * link to nothing leads where it points, and what is not there would be made in the directory it
 * is in, wherever that leads.
 */
async function realOf(path: string): Promise<string> {
  try {
    return await realpath(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const pointsTo = await readlink(path).catch(() => undefined)
  if (pointsTo !== undefined) return realOf(resolve(dirname(path), pointsTo))
  const directory = dirname(path)
  return directory === path ? path : join(await realOf(directory), basename(path))
}

/**
 * What to say when Claude Code would not read `AGENTS.md` in `cwd`: the nearest file it reads in
 * its place, and the line that imports `AGENTS.md` from where that file is. `undefined` when there
 * is no such file in `cwd` or above it, and when one of them has the line already. The
 * `.claude/CLAUDE.md` of the home directory is the user's own, which is read beside `AGENTS.md`.
 */
async function claudeNote(cwd: string): Promise<string | undefined> {
  const own = join(homedir(), '.claude/CLAUDE.md')
  let nearest: { file: string; line: string } | undefined
  for (let directory = cwd; ; directory = dirname(directory)) {
    for (const name of CLAUDE_FILES) {
      const file = join(directory, name)
      if (file === own) continue
      // A file that cannot be read, whatever the reason, is not one that was found.
      const text = await readFile(file, 'utf8').catch(() => undefined)
      if (text === undefined) continue
      // An import is read from the directory of the file that has it.
      const line = `@${slashed(relative(dirname(file), join(cwd, AGENTS_FILE)))}`
      if (text.split(/\s+/).includes(line)) return undefined
      nearest ??= { file: slashed(relative(cwd, file)), line }
    }
    if (directory === dirname(directory)) break
  }
  if (!nearest) return undefined
  return `\`${nearest.file}\` is read by Claude Code in place of \`AGENTS.md\`: add the line \`${nearest.line}\` to it, so that Claude Code loads the Varde section.`
}

const NO_CHECK_SCRIPT = `No \`${CHECK_SCRIPT.name}\` script was added, because there is no \`${MANIFEST_FILE}\` here: \`npx varde check\` does the same.`

/** The text of a file, or `undefined` when there is no such file. */
async function textOf(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The JSON object a file holds. */
function objectIn(path: string, text: string): Record<string, unknown> {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (error) {
    throw new InitError(`${path} is not valid JSON, so nothing was written: ${reasonOf(error)}`, { cause: error })
  }
  if (!isObject(json)) throw new InitError(`${path} does not hold a JSON object, so nothing was written.`)
  return json
}

/** Every line of a text that is a marker and nothing else. A line may end with a carriage return. */
function markerLines(text: string, marker: string): RegExpExecArray[] {
  return [...text.matchAll(new RegExp(`^${marker}\\r?$`, 'gm'))]
}

/**
 * `AGENTS.md` with the section in it. A file without the markers gets the section after what it
 * holds, with a blank line between. A file with them gets the section in place of what is from
 * the one to the other. What is outside them is as it was, and the section is written with the
 * line endings the file has.
 */
function withSection(path: string, before: string | undefined, text: string): string {
  if (before === undefined || before === '') return `${text}\n`
  const lineEnding = before.includes('\r\n') ? '\r\n' : '\n'
  const section = text.replaceAll('\n', lineEnding)
  const starts = markerLines(before, SECTION_START)
  const ends = markerLines(before, SECTION_END)
  if (starts.length === 0 && ends.length === 0) return `${before}${before.endsWith('\n') ? '' : lineEnding}${lineEnding}${section}${lineEnding}`
  const [start] = starts
  const [end] = ends
  // With one marker, with one of them twice, or with the end before the start, there is no telling
  // which text is the application's own.
  if (!start || !end || starts.length > 1 || ends.length > 1 || end.index < start.index)
    throw new InitError(
      `${path} does not have the line \`${SECTION_START}\` once, with the line \`${SECTION_END}\` once after it, so nothing was written. Put the two lines around the Varde section, or remove them all.`,
    )
  return `${before.slice(0, start.index)}${section}${before.slice(end.index + SECTION_END.length)}`
}

/** `.mcp.json` with the server in it, beside the servers and the other keys it holds already. */
function withServer(path: string, before: string | undefined): string {
  const config = before === undefined ? {} : objectIn(path, before)
  const servers = Object.hasOwn(config, 'mcpServers') ? config.mcpServers : {}
  if (!isObject(servers)) throw new InitError(`\`mcpServers\` in ${path} is not an object, so nothing was written.`)
  return `${JSON.stringify({ ...config, mcpServers: { ...servers, varde: MCP_SERVER_ENTRY } }, null, 2)}\n`
}

/**
 * `package.json` with the script that runs the check, when it has no script of that name. It is
 * written as it was read: with its indentation, its line endings, and its final newline or none.
 */
function withCheckScript(path: string, before: string): string {
  const manifest = objectIn(path, before)
  const scripts = Object.hasOwn(manifest, 'scripts') ? manifest.scripts : {}
  if (!isObject(scripts)) throw new InitError(`\`scripts\` in ${path} is not an object, so nothing was written.`)
  if (Object.hasOwn(scripts, CHECK_SCRIPT.name)) return before
  const indentation = /\n([ \t]+)"/.exec(before)?.[1] ?? '  '
  const lineEnding = before.includes('\r\n') ? '\r\n' : '\n'
  const after = JSON.stringify({ ...manifest, scripts: { ...scripts, [CHECK_SCRIPT.name]: CHECK_SCRIPT.command } }, null, indentation)
  return `${after}${before.endsWith('\n') ? '\n' : ''}`.replaceAll('\n', lineEnding)
}

/**
 * Sets an application up for a coding agent, in the directory `cwd`:
 *
 * - `AGENTS.md` gets the Varde section, made from `registry`, and keeps the rest of its text.
 * - `.claude/skills/build-varde-screen/SKILL.md` is the skill, whatever it was.
 * - `.mcp.json` gets the server `varde`, and keeps its other servers.
 * - `package.json`, if there is one, gets the script `varde:check`, if it has none.
 *
 * A file that already holds what it is to hold is not written again. An `AGENTS.md`, a
 * `.mcp.json` or a `package.json` that cannot be added to is an `InitError`, thrown before
 * anything is written. So is any of the four that is a link, or is reached through one, that
 * leads out of `cwd`: it is neither read nor written. A link that stays in `cwd` is written through.
 *
 * `notes` says what `init` does not do itself: that a `CLAUDE.md` Claude Code reads in place of
 * `AGENTS.md` is to import it, and that there is no `package.json` to add the script to.
 */
export async function init(options: { cwd: string; registry: Registry }): Promise<InitResult> {
  const cwd = resolve(options.cwd)
  const pathOf = (file: string) => join(cwd, file)
  const targets = [AGENTS_FILE, SKILL_FILE, MCP_FILE, MANIFEST_FILE]

  const realCwd = await realOf(cwd)
  for (const file of targets)
    if (!isInside(realCwd, await realOf(pathOf(file))))
      throw new InitError(`${pathOf(file)} is a link, or is reached through one, that leads outside ${cwd}, so nothing was written.`)

  const [agents, skill, mcp, manifest] = await Promise.all(targets.map((file) => textOf(pathOf(file))))

  const files = [
    { file: AGENTS_FILE, before: agents, after: withSection(pathOf(AGENTS_FILE), agents, agentsMd(options.registry)) },
    { file: SKILL_FILE, before: skill, after: SKILL_MD },
    { file: MCP_FILE, before: mcp, after: withServer(pathOf(MCP_FILE), mcp) },
    ...(manifest === undefined ? [] : [{ file: MANIFEST_FILE, before: manifest, after: withCheckScript(pathOf(MANIFEST_FILE), manifest) }]),
  ]

  const claude = await claudeNote(cwd)
  const notes = [...(claude === undefined ? [] : [claude]), ...(manifest === undefined ? [NO_CHECK_SCRIPT] : [])]

  const result: InitResult = { written: [], unchanged: [], notes }
  for (const { file, before, after } of files) {
    if (before === after) {
      result.unchanged.push(file)
      continue
    }
    await mkdir(dirname(pathOf(file)), { recursive: true })
    await writeFile(pathOf(file), after)
    result.written.push(file)
  }
  return result
}
