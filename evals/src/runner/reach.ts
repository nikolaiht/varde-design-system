import { readdir, readFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { componentsOf, pageOf } from '../scorer/workspace-files.ts'

// What the files a run wrote reach for outside its workspace. A build reads what a file imports,
// from wherever the import points: a production build of this application resolves an import of
// a path from the root of the file system, a pattern of files that leads upwards, and an
// `@import` in a style, and puts what it read into its output or its error. So a `.vue`, `.ts`
// or `.css` file can bring a file of the machine, or of the run beside it, into the workspace,
// where an agent reads it. The sandbox is there to keep a build from reading such a file. This
// is the other half, and needs no sandbox: the files a run wrote are read for every place they
// name, and each place that is not in the workspace is written down with the run, so that a
// person reads the files of that run before they are committed.
//
// It reads the text of the files and builds nothing. It finds what is written out, and of a path
// that is put together when it is run, the part that is written out. It does not follow what a
// file inside the workspace imports in its turn: the run could write no file but these.

/** The kinds of file a run writes, which are the kinds that are read. */
const READ = ['.vue', '.ts', '.css']

/** A text in quotes, of either kind, or between backticks: what it holds is the first group that took part. */
const QUOTED = String.raw`(?:'([^'\n]*)'|"([^"\n]*)"|\x60([^\x60]*)\x60)`

/** Where a file names another file, each with what is named in a group of `QUOTED` or of its own. */
const PLACES: RegExp[] = [
  // `import … from '…'` and `export … from '…'`, and an import for what it does alone: `import '…'`.
  new RegExp(String.raw`\bfrom\s*${QUOTED}`, 'g'),
  new RegExp(String.raw`\bimport\s*${QUOTED}`, 'g'),
  // An import that is made when it is run, and what Node and bundlers also read a path from.
  new RegExp(String.raw`\b(?:import|require)\s*\(\s*${QUOTED}`, 'g'),
  new RegExp(String.raw`\bnew\s+URL\s*\(\s*${QUOTED}`, 'g'),
  // In a style: `@import '…'`, and `url(…)` with or without quotes, which `@import url(…)` is too.
  new RegExp(String.raw`@import\s+${QUOTED}`, 'g'),
  new RegExp(String.raw`\burl\(\s*${QUOTED}\s*\)`, 'g'),
  /\burl\(\s*([^'"\x60)\s][^)\s]*)\s*\)/g,
]

/** `import.meta.glob(…)` and its older names, up to the end of its first argument: a pattern, or a list of them. */
const GLOB = /\bimport\.meta\.glob(?:Eager|Import)?\s*\(\s*(\[[^\]]*\]|'[^'\n]*'|"[^"\n]*"|\x60[^\x60]*\x60)/g

/** The names Nuxt gives the directory of the application, which here is the workspace: `~/x` and `@/x` are `x` in it, and so are `~~/x` and `@@/x`. */
const ALIAS = /^(?:~~|@@|~|@)\//

/** What begins an address that is not a file: a scheme, or `//host`. A `file:` address is a file. */
const ELSEWHERE_THAN_FILES = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i

/** The part of a path that is written out: up to a part that is put together when it is run, or a pattern that stands for many. */
const writtenOut = (path: string): string => path.split(/\$\{|[*?{[]/)[0] ?? ''

/**
 * Whether what a file names is outside the workspace. `from` is the directory of the file that
 * names it.
 *
 * - A `file:` address is a file by its whole path, and is outside unless that path is inside.
 * - A path from the root is one of two things to a build: a path from the workspace, or from the
 *   directory of what it serves as it is (`public/`), or else a path of the machine. It is inside
 *   only when the workspace holds what it names, as one of the first two.
 * - A path that begins with a name Nuxt gives the workspace is a path from the workspace.
 * - `~` otherwise, alone or with a name, is a home directory.
 * - A path that begins with a full stop is from the directory of the file.
 * - Anything else is a package or a part of Node, or an address that is no file: not outside.
 */
async function outside(named: string, from: string, workspace: string, there: (path: string) => Promise<boolean>): Promise<boolean> {
  const inside = (path: string): boolean => {
    const within = relative(workspace, path)
    return within !== '..' && !within.startsWith(`..${sep}`) && !isAbsolute(within)
  }
  const path = writtenOut(named.replace(/[?#].*$/s, ''))
  if (path === '') return false
  if (/^file:/i.test(path)) return !inside(resolve(path.replace(/^file:(?:\/\/[^/]*)?/i, '')))
  if (ELSEWHERE_THAN_FILES.test(path)) return false
  if (path.startsWith('/')) return !inside(join(workspace, path)) || !((await there(join(workspace, path))) || (await there(join(workspace, 'public', path))))
  if (ALIAS.test(path)) return !inside(resolve(workspace, path.replace(ALIAS, '')))
  if (path.startsWith('~')) return true
  if (path.startsWith('.')) return !inside(resolve(from, path))
  return false
}

/** Every text in quotes in a list of patterns, or the one text. */
const patternsIn = (argument: string): string[] => [...argument.matchAll(new RegExp(QUOTED, 'g'))].map((found) => found[1] ?? found[2] ?? found[3] ?? '')

/** Everything a text of a file names as another file: by an import, an `@import`, a `url()`, a pattern of files. */
export function namedIn(text: string): string[] {
  const named: string[] = []
  for (const place of PLACES) for (const found of text.matchAll(place)) named.push(found[1] ?? found[2] ?? found[3] ?? '')
  for (const found of text.matchAll(GLOB)) named.push(...patternsIn(found[1] ?? ''))
  return [...new Set(named.filter((name) => name !== ''))]
}

async function filesUnder(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name))
}

/**
 * What the files a run wrote, its page and its components, name outside the workspace: each as
 * `<file>: <what it names>`, the file as a path from the workspace, in order. None when every
 * file keeps to the workspace, to packages and to addresses that are no files.
 */
export async function reachesOutside(workspace: string, task: string): Promise<string[]> {
  const there = (path: string): Promise<boolean> =>
    readFile(path).then(
      () => true,
      // A directory is there too.
      (error: NodeJS.ErrnoException) => error.code === 'EISDIR',
    )
  const files = [join(workspace, pageOf(task)), ...(await filesUnder(join(workspace, componentsOf(task))))].filter((file) => READ.some((kind) => file.endsWith(kind)))
  const found: string[] = []
  for (const file of files.sort()) {
    const text = await readFile(file, 'utf8').catch(() => undefined)
    if (text === undefined) continue
    for (const named of namedIn(text)) if (await outside(named, dirname(file), workspace, there)) found.push(`${relative(workspace, file).split(sep).join('/')}: ${named}`)
  }
  return found
}
