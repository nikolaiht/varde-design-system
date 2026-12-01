import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import { ESLint } from 'eslint'
import tsParser from '@typescript-eslint/parser'
import type { TokenEntry } from '@varde/tokens'
import type { Linter, Rule } from 'eslint'
import { parseForESLint } from 'vue-eslint-parser'
import { loadRegistry, versionMismatch } from '../registry/load.ts'
import type { Registry } from '../registry/schema.ts'
import { loadTokens } from '../tokens/tokens.ts'
import { parseMessage } from './message.ts'
import { createPlugin } from './plugin.ts'
import { CANNOT_CHECK } from './styles.ts'

// The guardrails as one function: the files of an application, or a piece of code, in, and what
// was found out. It runs the rules of the plugin with ESLint, with a configuration of its own, so
// the answer is the same whatever linting the application has set up for itself.

/** One thing the guardrails found, or one thing they could not check. */
export interface Finding {
  /** Relative to `cwd`, with forward slashes. `<snippet>` for code that was given as text. */
  file: string
  line: number
  column: number
  endLine: number
  endColumn: number
  /** The guardrail that found it. `check-error` is something that could not be checked. */
  rule: 'no-raw-element' | 'no-hardcoded-color' | 'no-hardcoded-size' | 'no-unknown-token' | 'no-style-override' | 'check-error'
  found: string
  why: string
  instead: string
  more: string
}

export interface CheckResult {
  /** Sorted by file, then line, then column. */
  findings: Finding[]
  /** How many files the check was given to read, the ones it could not read among them, and the directories it could not look in. */
  filesChecked: number
  /** Said when the registry describes another version of `@varde/vue` than the one installed in `cwd`. */
  warning?: string
}

/** The file name of code that was given as text. */
const SNIPPET = '<snippet>'

/**
 * The directories whose files are installed, built or reported, not written: nothing in them is
 * checked. Neither is anything in a directory whose name starts with a full stop, which is what a
 * tool keeps for itself: `.nuxt`, `.output`, `.git`, the worktrees under `.claude`.
 */
const NOT_SOURCE = new Set(['node_modules', 'dist', 'coverage', 'storybook-static'])

function holdsSource(directory: string): boolean {
  return !directory.startsWith('.') && !NOT_SOURCE.has(directory)
}

/** The blocks of a `.vue` file beside its template. Markup beside them, in code that has no `<template>`, is the template. */
const BLOCKS_BESIDE_TEMPLATE = new Set(['script', 'style'])

/** The rules of the plugin, as `Finding` names them. */
const RULES = new Set(['no-raw-element', 'no-hardcoded-color', 'no-hardcoded-size', 'no-unknown-token', 'no-style-override'])

/** What is said about everything that could not be checked, after what it was. */
const CHECK_ERROR = {
  why: 'What cannot be read is not checked, so a problem in it would not be found.',
  instead: 'Syntax the guardrails read: a `.vue` file that parses, with styles in CSS or SCSS. Correct what is named, then check again.',
  more: 'MCP tool `check_code`, or `npx varde check --help`.',
}

/**
 * A syntax error in the template is kept by the parser, which reads on, so ESLint does not hear of
 * it. This rule says it. A start tag that closes itself, as in `<div />`, is an error to the HTML
 * specification and is what Vue templates are written with, so it is not one here.
 */
const templateSyntax: Rule.RuleModule = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    return {
      Program(program) {
        const template = (program as unknown as ReturnType<typeof parseForESLint>['ast']).templateBody
        for (const error of template?.errors ?? []) {
          if ('code' in error && error.code === 'non-void-html-element-start-tag-with-trailing-solidus') continue
          context.report({
            loc: { line: error.lineNumber, column: error.column },
            message: `Cannot check this template: it has a syntax error (${error.message.replace(/\.$/, '')}).`,
          })
        }
      },
    }
  },
}

/**
 * The directory ESLint is run in, and the file it is told the text is. ESLint is given text and
 * never a path of the application: which files are read is decided here, and ESLint would leave
 * out a file in a directory it ignores, and warn about what it finds in the directory it runs in.
 * So it runs in this module's directory, where there is nothing of the application's.
 */
const LINT_DIRECTORY = import.meta.dirname
const LINTED_AS = join(LINT_DIRECTORY, 'checked.vue')

/** The registry the build of this package wrote and the tokens of the tokens package, each read once, when it is first asked for. */
let ownRegistry: Registry | undefined
let ownTokens: TokenEntry[] | undefined

/** ESLint with the rules made from a registry and a list of tokens, kept for the next check against the same two. */
let made: { registry: Registry; tokens: TokenEntry[]; eslint: ESLint } | undefined

/**
 * ESLint with the rules made from the registry and the tokens. It looks for no configuration file
 * and reads no configuration comment, and the parser of the script is told to say nothing about
 * the version of TypeScript it finds: what it says, it says on stdout, which is the result's.
 */
function eslintFor(registry: Registry, tokens: TokenEntry[]): ESLint {
  if (made?.registry === registry && made.tokens === tokens) return made.eslint
  const plugin = createPlugin({ registry, tokens })
  const eslint = new ESLint({
    cwd: LINT_DIRECTORY,
    overrideConfigFile: true,
    overrideConfig: [
      plugin.configs?.recommended as Linter.Config,
      {
        files: ['**/*.vue'],
        languageOptions: { parserOptions: { onUnsupportedTypeScriptVersion: 'ignore' } },
        plugins: { check: { rules: { 'template-syntax': templateSyntax } } },
        rules: { 'check/template-syntax': 'error' },
      },
    ],
    allowInlineConfig: false,
  })
  made = { registry, tokens, eslint }
  return eslint
}

/** A place in a text, as ESLint counts: lines and columns from 1. */
interface Place {
  line: number
  column: number
}

/** Where a place in the text that was checked is in the text that was given. */
type Placed = (place: Place) => Place

function checkError(file: string, found: string, at?: { line: number; column: number; endLine: number; endColumn: number }): Finding {
  return { file, line: 1, column: 1, endLine: 1, endColumn: 1, ...at, rule: 'check-error', found, ...CHECK_ERROR }
}

/** A message of ESLint as a finding. `placed` says where a place in the checked text is in the code as it was given. */
function findingOf(file: string, message: Linter.LintMessage, placed: Placed): Finding {
  const start = placed({ line: message.line ?? 1, column: message.column ?? 1 })
  const end =
    message.endLine === undefined ? start : placed({ line: message.endLine, column: message.endColumn ?? message.column ?? 1 })
  const at = { line: start.line, column: start.column, endLine: end.line, endColumn: end.column }
  const rule = message.ruleId?.startsWith('varde/') ? message.ruleId.slice('varde/'.length) : undefined
  // Anything that is not a finding of a guardrail is something that stood in the way of checking:
  // a file that does not parse, a template with a syntax error, a style block that cannot be read.
  if (rule === undefined || !RULES.has(rule) || message.message.startsWith(CANNOT_CHECK))
    return checkError(file, message.message, at)
  return { file, ...at, rule: rule as Finding['rule'], ...parseMessage(message.message) }
}

/** Where each line of a text starts, counted as ESLint counts lines. */
function lineStartsOf(text: string): number[] {
  const starts = [0]
  for (const match of text.matchAll(/\r\n|[\r\n\u2028\u2029]/g)) starts.push(match.index + match[0].length)
  return starts
}

/** A part of the text that is checked: a stretch of the code as it was given, from `from`, or text that was put in. */
interface Piece {
  text: string
  from?: number
}

/**
 * A snippet as a `.vue` file, with where its places are in the snippet.
 *
 * Code with a `<template>` block at its top is a file already, and is checked as it is. An element
 * beside the block that is not a script or styles would be a custom block in a file, which is not
 * checked: in a snippet it is markup that was left outside the template, and is given as `beside`.
 * Code that is only scripts and styles is a file too. In any other code, everything at its top that is not a
 * `<script>` or a `<style>` block is markup, and is put in one `<template>`, with the blocks after
 * it. A `<template>` further in, such as one with `v-if`, is markup like the rest.
 */
function snippetAsFile(code: string): { text: string; placed: Placed; beside: { name: string; at: NonNullable<Parameters<typeof checkError>[2]> }[] } {
  const asItIs: ReturnType<typeof snippetAsFile> = { text: code, placed: (place: Place) => place, beside: [] }
  let fragment
  try {
    // The script is parsed as it is when the code is checked, so one in TypeScript is read.
    fragment = parseForESLint(code, { filePath: 'snippet.vue', parser: tsParser, onUnsupportedTypeScriptVersion: 'ignore' }).services?.getDocumentFragment?.()
  } catch {
    // Only a script is parsed in a way that can fail. What is wrong with it is said when the code is checked.
    return asItIs
  }
  const elements = (fragment?.children ?? []).filter((child) => child.type === 'VElement')
  if (elements.some((element) => element.name === 'template')) {
    const beside = elements
      .filter((element) => element.name !== 'template' && !BLOCKS_BESIDE_TEMPLATE.has(element.name))
      // The start tag is what is named. The parser counts columns from 0.
      .map(({ rawName, startTag: { loc } }) => ({
        name: rawName,
        at: { line: loc.start.line, column: loc.start.column + 1, endLine: loc.end.line, endColumn: loc.end.column + 1 },
      }))
    return { ...asItIs, beside }
  }
  const blocks = elements.filter((element) => BLOCKS_BESIDE_TEMPLATE.has(element.name)).map((element) => element.range)

  // The markup is what is before, between and after the blocks.
  const markup: [number, number][] = []
  let read = 0
  for (const [start, end] of blocks) {
    markup.push([read, start])
    read = end
  }
  markup.push([read, code.length])
  const written = markup.filter(([start, end]) => /\S/.test(code.slice(start, end)))
  if (blocks.length > 0 && written.length === 0) return asItIs

  const given = (ranges: [number, number][]) => ranges.flatMap(([from, end]): Piece[] => [{ text: code.slice(from, end), from }, { text: '\n' }])
  const pieces: Piece[] = [{ text: '<template>\n' }, ...given(written), { text: '</template>\n' }, ...given(blocks)]

  // Where each piece starts in the text that is checked.
  const starts: number[] = []
  let text = ''
  for (const piece of pieces) {
    starts.push(text.length)
    text += piece.text
  }
  const checkedLines = lineStartsOf(text)
  const givenLines = lineStartsOf(code)

  /** Where the code as it was given has what is at an offset of the checked text. In text that was put in, it is where the code before it ends. */
  function offsetInCode(offset: number): number {
    let index = starts.findLastIndex((start) => start <= offset)
    const piece = pieces[index]
    if (piece?.from !== undefined) return piece.from + (offset - (starts[index] ?? 0))
    for (index--; index >= 0; index--) {
      const before = pieces[index]
      if (before?.from !== undefined) return before.from + before.text.length
    }
    return written[0]?.[0] ?? 0
  }

  function placed({ line, column }: Place): Place {
    const offset = offsetInCode(Math.min(text.length, (checkedLines[line - 1] ?? text.length) + column - 1))
    const index = givenLines.findLastIndex((start) => start <= offset)
    return { line: index + 1, column: offset - (givenLines[index] ?? 0) + 1 }
  }

  return { text, placed, beside: [] }
}

/** The `.vue` files to check, and the directories that could not be looked in, each with the code of the error. */
interface Found {
  files: string[]
  unreadable: { directory: string; code: string }[]
}

/** The code of what the file system answered, such as `EACCES`. The message of the error has the path in it, as it is on this machine. */
function codeOf(error: unknown): string {
  return (error as NodeJS.ErrnoException).code ?? 'unknown error'
}

/** Adds the `.vue` files in the directory and in every directory under it that holds source, sorted. */
async function findIn(directory: string, found: Found): Promise<void> {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    found.unreadable.push({ directory, code: codeOf(error) })
    return
  }
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (holdsSource(entry.name)) await findIn(path, found)
    } else if (entry.isFile() && entry.name.endsWith('.vue')) found.files.push(path)
  }
}

/**
 * The files the paths name, each once. A directory is every `.vue` file under it. A file that is
 * named is checked if it is a `.vue` file, which is all the guardrails read. A path that does not
 * exist is kept, to be reported when it is read.
 */
async function filesOf(cwd: string, paths: string[]): Promise<Found> {
  const found: Found = { files: [], unreadable: [] }
  for (const path of paths) {
    const absolute = resolve(cwd, path)
    const stats = await stat(absolute).catch(() => undefined)
    if (stats?.isDirectory()) await findIn(absolute, found)
    else if (stats === undefined || absolute.endsWith('.vue')) found.files.push(absolute)
  }
  const once = <Item>(items: Item[], key: (item: Item) => string) => [...new Map(items.map((item) => [key(item), item])).values()]
  return { files: once(found.files, (file) => file), unreadable: once(found.unreadable, ({ directory }) => directory) }
}

/** What every check takes: the directory of the application, and what to check against when it is not what the package has. */
interface CheckOptions {
  cwd: string
  /** The registry of the components. Without it, the one the build of this package wrote. */
  registry?: Registry
  /** The tokens. Without them, the ones of the installed `@varde/tokens`. */
  tokens?: TokenEntry[]
}

/**
 * Checks the `.vue` files of an application, or a piece of code, against the guardrails.
 *
 * Without `paths`, every `.vue` file under `cwd` is checked. A path is a file or a directory,
 * relative to `cwd` or absolute, and a directory is checked with everything under it, but for
 * what is in a directory under it called `node_modules`, `dist`, `coverage` or `storybook-static`,
 * or by a name that starts with a full stop, such as `.nuxt` and `.git`.
 *
 * `code` is a whole `.vue` file, or a piece of one. Code with no `<template>` block at its top has
 * its markup checked as the content of a `<template>`: everything at its top that is not a
 * `<script>` or a `<style>` block, which are checked as the blocks they are. Every finding is
 * placed where it is in the code as it was given. In code that has a `<template>` block at its
 * top, markup beside the block is no part of the template, and is a `check-error` that says so.
 *
 * What could not be checked is a finding too, with the rule `check-error`: a file that does not
 * exist, a file or a directory that cannot be read, a syntax error, a style language that is not
 * CSS or SCSS. The ESLint configuration of the application is not read, and a comment cannot turn
 * a guardrail off.
 */
export async function check(input: (CheckOptions & { paths?: string[] }) | (CheckOptions & { code: string })): Promise<CheckResult> {
  const registry = input.registry ?? (ownRegistry ??= loadRegistry())
  const eslint = eslintFor(registry, input.tokens ?? (ownTokens ??= loadTokens()))
  const cwd = resolve(input.cwd)
  const inCwd = (absolute: string) => relative(cwd, absolute).split(sep).join('/') || '.'

  async function lint(file: string, text: string, placed: Placed = (place) => place): Promise<Finding[]> {
    const results = await eslint.lintText(text, { filePath: LINTED_AS })
    return results.flatMap((result) => result.messages.map((message) => findingOf(file, message, placed)))
  }

  const findings: Finding[] = []
  let filesChecked: number
  if ('code' in input) {
    filesChecked = 1
    const { text, placed, beside } = snippetAsFile(input.code)
    findings.push(...(await lint(SNIPPET, text, placed)))
    for (const { name, at } of beside)
      findings.push(
        checkError(SNIPPET, `Cannot check \`<${name}>\`: it is beside the \`<template>\` block, and markup is checked only inside it. Move it inside the \`<template>\`.`, at),
      )
  } else {
    const { files, unreadable } = await filesOf(cwd, input.paths ?? ['.'])
    filesChecked = files.length + unreadable.length
    for (const { directory, code } of unreadable)
      findings.push(checkError(inCwd(directory), `Cannot check this directory: it could not be read (${code}).`))
    for (const absolute of files) {
      const file = inCwd(absolute)
      let text: string
      try {
        text = await readFile(absolute, 'utf8')
      } catch (error) {
        const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
        findings.push(checkError(file, `Cannot check this file: it ${missing ? 'does not exist' : `could not be read (${codeOf(error)})`}.`))
        continue
      }
      findings.push(...(await lint(file, text)))
    }
  }

  findings.sort((a, b) => (a.file === b.file ? a.line - b.line || a.column - b.column : a.file < b.file ? -1 : 1))
  const warning = versionMismatch(registry, cwd)
  return { findings, filesChecked, ...(warning === undefined ? {} : { warning }) }
}
