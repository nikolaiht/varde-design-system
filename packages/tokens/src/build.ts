import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import StyleDictionary from 'style-dictionary'
import {
  commentStyles,
  formats,
  logVerbosityLevels,
  logWarningLevels,
  transforms,
} from 'style-dictionary/enums'
import type { File, TransformedToken } from 'style-dictionary/types'
import type { TokenEntry, TokenType } from './types.ts'

type Theme = 'light' | 'dark'

const PREFIX = 'vd'
const PLATFORM = 'css'
const PRIMITIVE_FILE = 'primitive.json'
// A record, so that the compiler rejects this list when it and `TokenType` disagree.
const TOKEN_TYPES: Record<TokenType, true> = {
  color: true,
  dimension: true,
  fontFamily: true,
  fontWeight: true,
  number: true,
  duration: true,
  cubicBezier: true,
  shadow: true,
}
const isTokenType = (type: string | undefined): type is TokenType =>
  type !== undefined && Object.hasOwn(TOKEN_TYPES, type)

// The package root is one level above this module, both in `src/` and when compiled to `dist/`.
const packageRoot = new URL('../', import.meta.url)
const sourceFile = (name: string) => fileURLToPath(new URL(`src/tokens/${name}`, packageRoot))
const generatedModule = fileURLToPath(new URL('src/generated.ts', packageRoot))

/** A token is semantic when it is not defined in the primitive file. Primitives are never emitted. */
const isSemantic = (token: TransformedToken) => basename(token.filePath) !== PRIMITIVE_FILE

const cssValue = (token: TransformedToken) => String(token.$value)

/** One `css/variables` rule holding the tokens that pass the filter. An array of selectors nests them. */
function rule(selector: string | string[], filter: (token: TransformedToken) => boolean): File {
  return { format: formats.cssVariables, filter, options: { selector } }
}

/**
 * Style Dictionary for one theme: the primitives plus that theme's semantic file, with every
 * reference resolved to its value.
 *
 * The transforms are listed one by one, not taken from the `css` transform group, because that
 * group also converts durations to seconds and would write `120ms` as `0.12s`.
 */
function styleDictionary(theme: Theme, files: File[]): StyleDictionary {
  return new StyleDictionary({
    source: [sourceFile(PRIMITIVE_FILE), sourceFile(`semantic.${theme}.json`)],
    usesDtcg: true,
    log: { verbosity: logVerbosityLevels.silent, warnings: logWarningLevels.error },
    platforms: {
      [PLATFORM]: {
        prefix: PREFIX,
        transforms: [
          transforms.nameKebab,
          transforms.colorCss,
          transforms.fontFamilyCss,
          transforms.cubicBezierCss,
          transforms.shadowCssShorthand,
        ],
        options: {
          outputReferences: false,
          showFileHeader: false,
          formatting: { commentStyle: commentStyles.none },
        },
        files,
      },
    },
  })
}

async function semanticTokens(dictionary: StyleDictionary): Promise<TransformedToken[]> {
  const { allTokens } = await dictionary.getPlatformTokens(PLATFORM)
  return allTokens.filter(isSemantic)
}

async function rules(dictionary: StyleDictionary): Promise<string[]> {
  const formatted = await dictionary.formatPlatform(PLATFORM)
  return formatted.map(({ output }) => {
    if (typeof output !== 'string') throw new Error('A theme block has no tokens to declare.')
    return output.trim()
  })
}

function tokenType(token: TransformedToken): TokenType {
  const type = token.$type
  if (!isTokenType(type))
    throw new Error(`Token ${token.path.join('.')} has the unsupported $type "${type}".`)
  return type
}

function description(token: TransformedToken): string {
  if (!token.$description) throw new Error(`Token ${token.path.join('.')} has no $description.`)
  return token.$description
}

/** The flat token list: every semantic token of the light theme, with its dark value beside it. */
function tokenEntries(light: TransformedToken[], dark: TransformedToken[]): TokenEntry[] {
  const lightNames = new Set(light.map(token => token.name))
  const darkByName = new Map(dark.map(token => [token.name, token]))
  for (const token of dark) {
    if (!lightNames.has(token.name))
      throw new Error(`Token ${token.path.join('.')} is in the dark theme but not in the light theme.`)
  }
  return light.map(token => {
    const darkToken = darkByName.get(token.name)
    if (darkToken && description(darkToken) !== description(token))
      throw new Error(`Token ${token.path.join('.')} is described differently in the two themes.`)
    return {
      name: token.name.slice(PREFIX.length + 1),
      cssVar: `--${token.name}`,
      type: tokenType(token),
      description: description(token),
      value: { light: cssValue(token), dark: cssValue(darkToken ?? token) },
    }
  })
}

function stylesheet(lightRules: string[], darkRules: string[]): string {
  const blocks = [
    '/* Varde design tokens. Generated from src/tokens/*.json by @varde/tokens. Do not edit. */',
    '/* The light theme, and every token that is the same in both themes. */\n' +
      lightRules.join('\n\n'),
    '/* The dark theme: first when it is forced, then when the system asks for it and light is not forced. */\n' +
      darkRules.join('\n\n'),
  ]
  return `${blocks.join('\n\n')}\n`
}

function typedModule(entries: TokenEntry[]): string {
  return [
    '// Generated from src/tokens/*.json by src/build.ts. Do not edit.',
    "import type { TokenEntry } from './types.ts'",
    '',
    `export const tokens = ${JSON.stringify(entries, null, 2)} as const satisfies readonly TokenEntry[]`,
    '',
  ].join('\n')
}

/**
 * Writes a file only when its content differs, and then in one step. The generated module is
 * imported by code that may be running while a build happens, so it is never left half-written.
 */
async function writeIfChanged(file: string, content: string): Promise<void> {
  const current = await readFile(file, 'utf8').catch(() => undefined)
  if (current === content) return
  const temporary = `${file}.${process.pid}.tmp`
  await writeFile(temporary, content)
  await rename(temporary, file)
}

/**
 * Builds the tokens from the JSON sources: `tokens.css` and `tokens.json` in `outDir`, and the
 * typed token list in `src/generated.ts` of this package.
 */
export async function buildTokens(outDir: string): Promise<void> {
  const light = styleDictionary('light', [rule(':root', isSemantic)])
  const lightTokens = await semanticTokens(light)
  const lightValues = new Map(lightTokens.map(token => [token.name, cssValue(token)]))

  // The dark rules declare only what the dark theme changes. Everything else is inherited from `:root`.
  const changesInDark = (token: TransformedToken) =>
    isSemantic(token) && cssValue(token) !== lightValues.get(token.name)
  const dark = styleDictionary('dark', [
    rule('[data-theme="dark"]', changesInDark),
    rule(['@media (prefers-color-scheme: dark)', ':root:not([data-theme="light"])'], changesInDark),
  ])
  const darkTokens = await semanticTokens(dark)

  const entries = tokenEntries(lightTokens, darkTokens)
  const css = stylesheet(await rules(light), await rules(dark))

  await mkdir(outDir, { recursive: true })
  await writeFile(join(outDir, 'tokens.css'), css)
  await writeFile(join(outDir, 'tokens.json'), `${JSON.stringify(entries, null, 2)}\n`)
  await writeIfChanged(generatedModule, typedModule(entries))
}
