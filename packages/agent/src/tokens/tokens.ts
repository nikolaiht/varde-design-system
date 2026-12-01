import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import type { TokenEntry, TokenType } from '@varde/tokens'
import { isHexColour, oklab, parseColour } from './colours.ts'

// The tokens, as the tokens package ships them, which of them a name that is not a token, or a
// value written out by hand, was most likely meant to be, and which of them a search is for.

/** What every custom property of Varde begins with: a token, and what a component keeps for itself. */
export const TOKEN_PREFIX = '--vd-'

/**
 * The tokens of the installed `@varde/tokens`, read from the `tokens.json` it exports. The tokens
 * package is a peer of this one, so it is the one the application has installed, found from where
 * this package is. `from` is a module to look from in its place.
 */
export function loadTokens(from: string | URL = import.meta.url): TokenEntry[] {
  let file: string
  try {
    file = createRequire(from).resolve('@varde/tokens/tokens.json')
  } catch (error) {
    throw new Error(
      '`@varde/tokens` is not installed. `@varde/agent` reads the tokens of the application, so install it beside `@varde/agent`, for example with `pnpm add @varde/tokens`.',
      { cause: error },
    )
  }
  return JSON.parse(readFileSync(file, 'utf8')) as TokenEntry[]
}

/** How many characters must be inserted, removed or replaced to turn `from` into `to`. */
export function editDistance(from: string, to: string): number {
  // One row of the table at a time: `row[j]` is the distance from the part of `from` read so far
  // to the first `j` characters of `to`.
  let row = Array.from({ length: to.length + 1 }, (_, index) => index)
  for (let i = 1; i <= from.length; i++) {
    const next = [i]
    for (let j = 1; j <= to.length; j++) {
      const replaced = (row[j - 1] ?? 0) + (from[i - 1] === to[j - 1] ? 0 : 1)
      next.push(Math.min(replaced, (row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1))
    }
    row = next
  }
  return row[to.length] ?? 0
}

/** How many of the parts of two names, as the dashes divide them, are the same from the start: two for `color-text-a` and `color-text-b`. */
function sharedParts(one: string, other: string): number {
  const parts = other.split('-')
  const differs = one.split('-').findIndex((part, index) => part !== parts[index])
  return differs === -1 ? one.split('-').length : differs
}

/**
 * The `limit` tokens whose names are nearest to `name`, nearest first. A token that begins with
 * more of the parts of the name is nearer, so `space-huge` is nearest the spacing tokens, and
 * among those that begin with as many, the one fewest edits away. Tokens that are equally near
 * keep the order they have in `tokens`. `name` is a token name (`space-m`) or its custom property
 * (`--vd-space-m`).
 */
export function nearestByName(tokens: TokenEntry[], name: string, limit = 3): TokenEntry[] {
  const wanted = name.startsWith(TOKEN_PREFIX) ? name.slice(TOKEN_PREFIX.length) : name
  return tokens
    .map((token) => ({ token, shared: sharedParts(wanted, token.name), distance: editDistance(wanted, token.name) }))
    .sort((a, b) => b.shared - a.shared || a.distance - b.distance)
    .slice(0, limit)
    .map(({ token }) => token)
}

/**
 * The tokens whose values can be compared with a value written out by hand, grouped by what they
 * are for. Every token with such a value is in a group: a typeface, an easing curve and a shadow
 * are in none.
 */
export type TokenGroup =
  | 'text'
  | 'surface'
  | 'border'
  | 'fill'
  | 'overlay'
  | 'space'
  | 'radius'
  | 'font-size'
  | 'size'
  | 'border-width'
  | 'focus-ring'
  | 'line-height'
  | 'font-weight'
  | 'duration'

/** The kinds of value there are to compare: two values of one kind are some distance apart. */
type ValueKind = 'colour' | 'length' | 'number' | 'time'

/** What the name of every token of a group begins with, and the kind of value the tokens hold. */
const GROUPS: Record<TokenGroup, { prefix: string; kind: ValueKind }> = {
  text: { prefix: 'color-text-', kind: 'colour' },
  surface: { prefix: 'color-surface-', kind: 'colour' },
  border: { prefix: 'color-border-', kind: 'colour' },
  fill: { prefix: 'color-fill-', kind: 'colour' },
  overlay: { prefix: 'color-overlay-', kind: 'colour' },
  space: { prefix: 'space-', kind: 'length' },
  radius: { prefix: 'radius-', kind: 'length' },
  'font-size': { prefix: 'font-size-', kind: 'length' },
  size: { prefix: 'size-', kind: 'length' },
  'border-width': { prefix: 'border-width-', kind: 'length' },
  'focus-ring': { prefix: 'focus-ring-', kind: 'length' },
  'line-height': { prefix: 'line-height-', kind: 'number' },
  'font-weight': { prefix: 'font-weight-', kind: 'number' },
  duration: { prefix: 'duration-', kind: 'time' },
}

/** The groups whose tokens hold a colour, in the order a search gives them. */
export const COLOUR_GROUPS = ['text', 'surface', 'border', 'fill', 'overlay'] as const satisfies readonly TokenGroup[]

/** The groups whose tokens hold a kind of value, in the order a search gives them. */
const GROUPS_OF: Record<ValueKind, readonly TokenGroup[]> = {
  colour: COLOUR_GROUPS,
  length: ['space', 'radius', 'font-size', 'size', 'border-width', 'focus-ring'],
  number: ['font-weight', 'line-height'],
  time: ['duration'],
}

/** The tokens of a group, or of several groups, in the order they have in `tokens`. */
export function tokensOf(tokens: TokenEntry[], group: TokenGroup | readonly TokenGroup[]): TokenEntry[] {
  const prefixes = (typeof group === 'string' ? [group] : group).map((each) => GROUPS[each].prefix)
  return tokens.filter((token) => prefixes.some((prefix) => token.name.startsWith(prefix)))
}

const LENGTH = /^([+-]?(?:\d+\.?\d*|\.\d+))(px|rem)$/i
const TIME = /^([+-]?(?:\d+\.?\d*|\.\d+))(ms|s)$/i
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/

/** How many px a rem is when lengths are compared: the font size of a browser that has not been told otherwise. */
const PX_PER_REM = 16

/** A length written in px or rem, in px. `undefined` for any other value. */
function inPx(value: string): number | undefined {
  const [, number, unit] = LENGTH.exec(value.trim()) ?? []
  // Digits enough are a number too large to be one, and nothing is near that.
  if (number === undefined || !Number.isFinite(Number(number))) return undefined
  return unit?.toLowerCase() === 'rem' ? Number(number) * PX_PER_REM : Number(number)
}

/** A time written in ms or s, in ms. `undefined` for any other value. */
function inMs(value: string): number | undefined {
  const [, number, unit] = TIME.exec(value.trim()) ?? []
  if (number === undefined || !Number.isFinite(Number(number))) return undefined
  return unit?.toLowerCase() === 's' ? Number(number) * 1000 : Number(number)
}

/** The numbers the keywords of `font-weight` stand for. `bolder` and `lighter` depend on the parent, so they stand for none. */
const FONT_WEIGHT: Record<string, number> = { normal: 400, bold: 700 }

/**
 * A value as the point it is compared from, by what the group holds: a colour in Oklab with its
 * alpha beside it, a length in px, a time in ms, a line height or a font weight as its number.
 * `undefined` when the value is not of that kind, or is written in a way that cannot be compared.
 */
function measure(group: TokenGroup, value: string): number[] | undefined {
  const written = value.trim()
  const { kind } = GROUPS[group]
  if (kind === 'colour') {
    const colour = parseColour(written)
    // Alpha is from 0 to 1, as the lightness of Oklab is: half as opaque is as far as half as light.
    return colour && [...oklab(colour.rgb), colour.alpha]
  }
  if (kind === 'length' || kind === 'time') {
    const amount = kind === 'length' ? inPx(written) : inMs(written)
    return amount === undefined ? undefined : [amount]
  }
  if (group === 'font-weight' && Object.hasOwn(FONT_WEIGHT, written.toLowerCase()))
    return [FONT_WEIGHT[written.toLowerCase()] ?? 0]
  return NUMBER.test(written) && Number.isFinite(Number(written)) ? [Number(written)] : undefined
}

/** A token of a group, and how far its value in the light theme is from a value. */
interface Measured {
  token: TokenEntry
  /** Where the group of the token is among the groups that were searched. */
  group: number
  distance: number
}

/** Every token of the groups whose value can be compared with the value, with how far from it the token is. */
function distancesFrom(tokens: TokenEntry[], groups: readonly TokenGroup[], value: string): Measured[] {
  const measured: Measured[] = []
  for (const [group, each] of groups.entries()) {
    const wanted = measure(each, value)
    if (!wanted) continue
    for (const token of tokensOf(tokens, each)) {
      const point = measure(each, token.value.light)
      if (point) measured.push({ token, group, distance: Math.hypot(...point.map((part, index) => part - (wanted[index] ?? 0))) })
    }
  }
  return measured
}

function byName(a: Measured, b: Measured): number {
  return a.token.name < b.token.name ? -1 : a.token.name > b.token.name ? 1 : 0
}

/**
 * The tokens of a group nearest to a CSS value, nearest first. Tokens that are equally near are in
 * the order of their names, so the answer is the same every time. A colour is compared with the
 * values of the light theme, in Oklab, and its alpha counts: a colour that is half transparent is
 * nearer a token that is too. A length is compared in px, with a rem as 16px, and a time in ms.
 * Several groups are searched as one. The answer is empty when the value cannot be compared with
 * the tokens of the group: a length in `em`, a colour made with `color-mix()`, a keyword.
 */
export function nearestByValue(
  tokens: TokenEntry[],
  group: TokenGroup | readonly TokenGroup[],
  value: string,
  limit = 2,
): TokenEntry[] {
  return distancesFrom(tokens, typeof group === 'string' ? [group] : group, value)
    .sort((a, b) => a.distance - b.distance || byName(a, b))
    .slice(0, limit)
    .map(({ token }) => token)
}

/** A hex colour, or `rgb()` or `hsl()` with what is in it, where it is not the end of a longer word. */
const COLOUR_IN_TEXT = /#[0-9a-f]+\b|(?<![\w-])(?:rgb|hsl)a?\([^()]*\)/gi
/**
 * A number with a unit after it, or with none, where it is a word of its own: not the end of a
 * longer word or of a name such as `space-2xs`. A sign before it is not part of it, so `-4px` is
 * searched for as `4px`, which is how far from nothing it is.
 */
const AMOUNT_IN_TEXT = /(?<![\w.#]|\w-)(?:\d+\.?\d*|\.\d+)([a-z%]*)(?!\w|\.\d|-\w)/gi

/** The kind of value a number is by the unit it has. A unit that is not here makes it no value. */
const KIND_OF_UNIT: Record<string, ValueKind> = { px: 'length', rem: 'length', ms: 'time', s: 'time', '': 'number' }

/** The words that say a value is about what is searched for. Beside a number, they leave it a value. */
const SAYS_ABOUT = new Set(['about', 'around', 'approximately', 'ca', 'circa'])

/** The words of a search with a value in it that say what the value is for: not the value, and not a word that says nothing. */
function wordsBeside(query: string, value: string): string[] {
  return wordsOf(query.replace(value, ' ')).filter((word) => !SAYS_NOTHING.has(word) && !SAYS_ABOUT.has(word))
}

/**
 * The first value that is written in a search, with its kind: a colour if there is one, or else a
 * length or a time, or else a number without a unit. A number without a unit is as often a count
 * as a value ("2 columns"), so it is a value only when it is all the search is, alone or with a
 * word that says it is about that ("about 700", "~1.5").
 */
function valueIn(query: string): { value: string; kind: ValueKind } | undefined {
  const colour = (query.match(COLOUR_IN_TEXT) ?? []).find((written) => !written.startsWith('#') || isHexColour(written))
  if (colour !== undefined) return { value: colour, kind: 'colour' }
  // What is left when the colours are taken out, so a channel of `rgb()` is not read as a number.
  const amounts = [...query.replace(COLOUR_IN_TEXT, ' ').matchAll(AMOUNT_IN_TEXT)]
    .map(([value, unit = '']) => ({ value, kind: KIND_OF_UNIT[unit.toLowerCase()] }))
    .filter((amount): amount is { value: string; kind: ValueKind } => amount.kind !== undefined)
  const withUnit = amounts.find(({ kind }) => kind !== 'number')
  if (withUnit) return withUnit
  const [number] = amounts
  const others = number === undefined ? [] : wordsOf(query.replace(number.value, ' ')).filter((word) => !SAYS_ABOUT.has(word))
  return others.length === 0 ? number : undefined
}

/** The words of a text, in lower case: what is between everything that is not a letter or a digit. */
function wordsOf(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word !== '')
}

/** The words that say nothing about what is searched for. */
const SAYS_NOTHING = new Set(['a', 'an', 'the', 'for', 'of', 'to', 'in', 'on', 'with', 'is', 'it', 'are', 'be', 'which', 'what', 'that', 'this', 'and', 'or', 'token', 'tokens'])

/** How short a word of a token can be and still be what a longer word of a search begins with: `error` for `errors`. */
const SHORTEST_STEM = 3

/**
 * Whether a word of a search is a word of a token: the one begins with the other, so `card` finds
 * `cards` and `errors` finds `error`.
 */
function isWord(searched: string, ofToken: string): boolean {
  return ofToken.startsWith(searched) || (ofToken.length >= SHORTEST_STEM && searched.startsWith(ofToken))
}

/** How well a token matches the words of a search: how many of them it has, and how many of those in its name. */
function matchOf(token: TokenEntry, words: string[]): { words: number; inName: number } {
  // As it is written where it is used, `var(--vd-space-m)`, so that can be searched for as it is.
  const name = wordsOf(`var(${token.cssVar})`)
  const description = wordsOf(token.description)
  const match = { words: 0, inName: 0 }
  for (const word of words) {
    const inName = name.some((each) => isWord(word, each))
    if (inName) match.inName++
    if (inName || description.some((each) => isWord(word, each))) match.words++
  }
  return match
}

/** A token a search found. `exact` is there when the search was by value: whether the token has that very value. */
export type FoundToken = TokenEntry & { exact?: boolean }

/** How near two values are when they are the same value, written two ways: `1rem` and `16px`. */
const SAME = 1e-9

/**
 * The tokens a search is for: by what a token is for ("subtle text", "card background"), or by a
 * value ("16px", "#1f6f54", "700", "120ms").
 *
 * A search with a value in it is by value: a colour as hex, `rgb()` or `hsl()`, a length in px or
 * rem, a time in ms or s, or a number without a unit. The answer is the tokens whose values are
 * nearest, nearest first, among every group of tokens that holds that kind of value, and each
 * says whether it is `exact`, which the first ones are when any is. Tokens that are equally near
 * are first the ones that have more of the other words of the search in their name or their
 * description, so "a gap of about 16px" gives the spacing before the radius and the font size.
 * After that they are in the order of the groups (for a length: spacing, radii, font sizes, sizes,
 * border widths, the focus ring), then in the order of their names. The values are compared as
 * `nearestByValue` compares them.
 *
 * Any other search is by words, without the ones that say nothing (`a`, `the`, `for`, `of`…). A
 * token matches when it has at least one of the words in its name, as it is written where it is
 * used (`var(--vd-space-m)`), or in its description. A word of the search and a word of the token
 * are the same when one begins with the other. The token with the most of the words is first,
 * then the one with more of them in its name, and tokens that match equally well keep the order
 * of `tokens`.
 *
 * `type` leaves out the tokens of every other type. At most `limit` tokens are returned.
 */
export function searchTokens(
  tokens: TokenEntry[],
  query: string,
  options: { type?: TokenType; limit?: number } = {},
): { matchedBy: 'value' | 'text'; tokens: FoundToken[] } {
  const { type, limit = 8 } = options
  const searched = type === undefined ? tokens : tokens.filter((token) => token.type === type)
  const written = valueIn(query)
  if (written) {
    const words = wordsBeside(query, written.value)
    const nearest = distancesFrom(searched, GROUPS_OF[written.kind], written.value)
      .map((measured) => ({ ...measured, words: matchOf(measured.token, words).words }))
      .sort((a, b) => a.distance - b.distance || b.words - a.words || a.group - b.group || byName(a, b))
      .slice(0, limit)
    return { matchedBy: 'value', tokens: nearest.map(({ token, distance }) => ({ ...token, exact: distance < SAME })) }
  }
  const words = wordsOf(query).filter((word) => !SAYS_NOTHING.has(word))
  const matching = searched
    .map((token) => ({ token, match: matchOf(token, words) }))
    .filter(({ match }) => match.words > 0)
    .sort((a, b) => b.match.words - a.match.words || b.match.inName - a.match.inName)
    .slice(0, limit)
  return { matchedBy: 'text', tokens: matching.map(({ token }) => token) }
}

/** The value of a token in the light theme, as it is shown: a length in rem in px, which is what it is compared in. */
export function shownValue(token: TokenEntry): string {
  const px = token.type === 'dimension' ? inPx(token.value.light) : undefined
  return px === undefined ? token.value.light : `${px}px`
}

/**
 * A token as a guardrail names it beside its value in the light theme: `var(--vd-space-m)` in
 * backticks, then `(16px)`. A token to be used `negative` is named as the `calc()` that turns it
 * negative.
 */
export function withValue(token: TokenEntry, negative = false): string {
  const value = shownValue(token)
  return negative ? `\`calc(-1 * var(${token.cssVar}))\` (-${value})` : `\`var(${token.cssVar})\` (${value})`
}
