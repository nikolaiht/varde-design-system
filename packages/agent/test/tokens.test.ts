import { tokens as exported } from '@varde/tokens'
import type { TokenEntry } from '@varde/tokens'
import { execFile } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { expect, test } from 'vitest'
import { loadTokens, nearestByName, nearestByValue, searchTokens, shownValue, tokensOf, withValue } from '../src/tokens/tokens.ts'
import { tokens as valued } from './guardrail-fixtures.ts'

function token(name: string): TokenEntry {
  return { name, cssVar: `--vd-${name}`, type: 'dimension', description: `The ${name} token.`, value: { light: '0', dark: '0' } }
}

const few = ['color-text-default', 'space-s', 'space-m', 'space-l', 'radius-m'].map(token)

test('the tokens are the list the tokens package ships', () => {
  const tokens = loadTokens()
  expect(tokens).toEqual(exported)
  expect(tokens.find((entry) => entry.name === 'space-m')).toMatchObject({ cssVar: '--vd-space-m', type: 'dimension' })
  for (const entry of tokens) expect(entry.cssVar, entry.name).toBe(`--vd-${entry.name}`)
})

// The tokens are a peer of the package: an application that has not installed them is told to.
// It is asked in a process of its own, without the `NODE_PATH` the package manager gives a script
// it runs, which leads to the packages of this workspace from anywhere.
test('where the tokens package is not installed, the error says to install it', async () => {
  const module = pathToFileURL(join(import.meta.dirname, '../src/tokens/tokens.ts')).href
  const from = join(tmpdir(), 'varde-agent-no-tokens', 'module.js')
  const script = `const { loadTokens } = await import(${JSON.stringify(module)}); loadTokens(${JSON.stringify(from)})`
  const run = promisify(execFile)(process.execPath, ['--input-type=module', '--eval', script], { env: { ...process.env, NODE_PATH: '' } })
  await expect(run).rejects.toMatchObject({ stderr: expect.stringContaining('`@varde/tokens` is not installed') as unknown })
  await expect(run).rejects.toMatchObject({ stderr: expect.stringContaining('pnpm add @varde/tokens') as unknown })
})

// A name that is not a token was most likely meant to be one of the same kind: `space-huge` is a
// spacing, though `shadow-raised` and `space-xs` are as few edits from it.
test('the nearest tokens are first the ones that begin with the same parts of the name', () => {
  const real = loadTokens()
  for (const name of ['--vd-space-huge', 'space-huge', '--vd-space-medium', '--vd-space-10'])
    for (const entry of nearestByName(real, name)) expect(entry.name, name).toMatch(/^space-/)
  for (const entry of nearestByName(real, '--vd-color-text-muted')) expect(entry.name).toMatch(/^color-text-/)
  expect(nearestByName(real, '--vd-color-text-subtel')[0]?.name).toBe('color-text-subtle')
  // Among the ones that begin the same, the fewest edits first.
  expect(nearestByName(few, 'space-n', 4).map((entry) => entry.name)).toEqual(['space-s', 'space-m', 'space-l', 'radius-m'])
  expect(nearestByName(few, 'radius-s', 2).map((entry) => entry.name)).toEqual(['radius-m', 'space-s'])
  // `shade-huge` is two edits from `space-huge` and `space-xs` is four, and the spacing is first.
  expect(nearestByName(['shade-huge', 'space-xs'].map(token), 'space-huge').map((entry) => entry.name)).toEqual(['space-xs', 'shade-huge'])
  expect(nearestByName(['color-surface-muted', 'color-text-subtle', 'color-text-default'].map(token), 'color-text-muted', 2).map((entry) => entry.name)).toEqual(['color-text-subtle', 'color-text-default'])
  // A name that begins as no token does is as near as its edits make it.
  expect(nearestByName(few, 'spacing-m', 1).map((entry) => entry.name)).toEqual(['space-m'])
})

test('the nearest tokens are the ones whose names take the fewest edits to reach', () => {
  expect(nearestByName(few, 'space-medium').map((entry) => entry.name)).toEqual(['space-m', 'space-s', 'space-l'])
  expect(nearestByName(few, 'radius-n').map((entry) => entry.name)).toEqual(['radius-m', 'space-s', 'space-m'])
})

test('a name can be given as the custom property', () => {
  expect(nearestByName(few, '--vd-space-medium')).toEqual(nearestByName(few, 'space-medium'))
})

test('tokens that are equally near keep the order of the list', () => {
  expect(nearestByName(few, 'space-x').map((entry) => entry.name)).toEqual(['space-s', 'space-m', 'space-l'])
})

test('the limit is how many are returned, and three is the default', () => {
  expect(nearestByName(few, 'space-m', 1).map((entry) => entry.name)).toEqual(['space-m'])
  expect(nearestByName(few, 'space-m', 10)).toHaveLength(5)
  expect(nearestByName([], 'space-m')).toEqual([])
})

const names = (entries: TokenEntry[]) => entries.map((entry) => entry.name)

test('a group is the tokens whose names begin as the group does', () => {
  const tokens = loadTokens()
  expect(names(tokensOf(tokens, 'border'))).not.toContain('border-width-default')
  expect(names(tokensOf(tokens, 'text'))).toContain('color-text-default')
  expect(names(tokensOf(tokens, 'space'))).toEqual([
    'space-2xs', 'space-xs', 'space-s', 'space-m', 'space-l', 'space-xl', 'space-2xl', 'space-3xl',
  ])
})

test('the nearest tokens of a group are the ones whose values are nearest, and two is the default', () => {
  expect(names(nearestByValue(valued, 'space', '15px'))).toEqual(['space-m', 'space-s'])
  expect(names(nearestByValue(valued, 'space', '5px'))).toEqual(['space-xs', 'space-2xs'])
  expect(names(nearestByValue(valued, 'font-size', '0.9rem'))).toEqual(['font-size-s', 'font-size-m'])
  expect(names(nearestByValue(valued, 'radius', '600px'))).toEqual(['radius-full', 'radius-m'])
  expect(names(nearestByValue(valued, 'line-height', '1.4'))).toEqual(['line-height-base', 'line-height-tight'])
  expect(names(nearestByValue(valued, 'font-weight', '450', 1))).toEqual(['font-weight-medium'])
  expect(names(nearestByValue(valued, 'space', '15px', 4))).toEqual(['space-m', 'space-s', 'space-l', 'space-xs'])
})

test('the nearest space token to 15px in the real list is the one of 16px', () => {
  expect(nearestByValue(loadTokens(), 'space', '15px')[0]?.name).toBe('space-m')
})

test('a length in rem is compared at 16px to the rem', () => {
  expect(names(nearestByValue(valued, 'space', '0.5rem', 1))).toEqual(['space-s'])
  expect(names(nearestByValue(valued, 'radius', '998px', 1))).toEqual(['radius-full'])
})

test('tokens that are equally near are in the order of their names', () => {
  // 8px and 24px are both 8px from 16px.
  expect(names(nearestByValue(valued, 'space', '16px', 3))).toEqual(['space-m', 'space-l', 'space-s'])
  // 500 and 700 are both 100 from 600.
  expect(names(nearestByValue(valued, 'font-weight', '600'))).toEqual(['font-weight-bold', 'font-weight-medium'])
})

test("a hex colour's nearest text token is the same when asked twice", () => {
  const first = nearestByValue(valued, 'text', '#fff')
  expect(names(first)).toEqual(['color-text-on-action', 'color-text-on-danger'])
  expect(nearestByValue(valued, 'text', '#fff')).toEqual(first)
  expect(names(nearestByValue([...valued].reverse(), 'text', '#fff'))).toEqual(names(first))
})

test('a colour is compared by how it looks, in the light theme', () => {
  expect(names(nearestByValue(valued, 'text', '#000'))).toEqual(['color-text-default', 'color-text-subtle'])
  expect(names(nearestByValue(valued, 'surface', '#fafafa'))).toEqual(['color-surface-default', 'color-surface-raised'])
  expect(names(nearestByValue(valued, 'border', '#ccc'))).toEqual(['color-border-default', 'color-border-strong'])
  const dark: TokenEntry = { ...token('color-text-night'), type: 'color', value: { light: '#ffffff', dark: '#000000' } }
  expect(names(nearestByValue([dark, ...valued], 'text', '#000', 1))).toEqual(['color-text-default'])
})

test('a colour can be written as hex, rgb(), hsl() or a name', () => {
  const white = names(nearestByValue(valued, 'text', '#ffffff'))
  for (const written of ['#FFF', '#ffff', '#ffffff80', 'rgb(255, 255, 255)', 'rgba(255 255 255 / 50%)', 'rgb(100% 100% 100%)', 'hsl(0 0% 100%)', 'hsla(120deg, 0%, 100%, 1)', 'White'])
    expect(names(nearestByValue(valued, 'text', written)), written).toEqual(white)
  // Pure green is nearer the green of the action than white or the greys.
  expect(names(nearestByValue(valued, 'surface', 'hsl(120 100% 25%)', 1))).toEqual(['color-surface-action'])
  expect(names(nearestByValue(valued, 'surface', 'green', 1))).toEqual(['color-surface-action'])
})

test('several groups are searched as one', () => {
  expect(names(nearestByValue(valued, ['text', 'surface', 'border'], '#1f5a3b'))).toEqual([
    'color-border-action',
    'color-surface-action',
  ])
})

test('a value that cannot be compared with the tokens of the group has no nearest token', () => {
  expect(nearestByValue(valued, 'space', '1em')).toEqual([])
  expect(nearestByValue(valued, 'space', 'auto')).toEqual([])
  expect(nearestByValue(valued, 'line-height', '24px')).toEqual([])
  expect(nearestByValue(valued, 'font-weight', 'bolder')).toEqual([])
  expect(nearestByValue(valued, 'text', 'color-mix(in srgb, red, blue)')).toEqual([])
  expect(nearestByValue(valued, 'text', 'rgb(from red r g b)')).toEqual([])
  expect(nearestByValue(valued, 'text', 'CanvasText')).toEqual([])
  expect(nearestByValue([], 'space', '4px')).toEqual([])
  // A number too large to be one is not a length, a line height or a weight.
  expect(nearestByValue(valued, 'space', `${'9'.repeat(400)}px`)).toEqual([])
  expect(nearestByValue(valued, 'line-height', '9'.repeat(400))).toEqual([])
  expect(nearestByValue(valued, 'font-weight', '9'.repeat(400))).toEqual([])
})

test('the keywords of font-weight are the numbers they stand for', () => {
  expect(names(nearestByValue(valued, 'font-weight', 'bold', 1))).toEqual(['font-weight-bold'])
  expect(names(nearestByValue(valued, 'font-weight', 'normal', 1))).toEqual(['font-weight-regular'])
})

test('a token is shown with its light value, a length in px', () => {
  const shown = (name: string) => withValue(valued.find((entry) => entry.name === name) as TokenEntry)
  expect(shown('space-m')).toBe('`var(--vd-space-m)` (16px)')
  expect(shown('space-2xs')).toBe('`var(--vd-space-2xs)` (2px)')
  expect(shown('radius-full')).toBe('`var(--vd-radius-full)` (999px)')
  expect(shown('color-text-default')).toBe('`var(--vd-color-text-default)` (#23211c)')
  expect(shown('line-height-base')).toBe('`var(--vd-line-height-base)` (1.5)')
  expect(shown('font-weight-bold')).toBe('`var(--vd-font-weight-bold)` (700)')
})

const real = loadTokens()
const found = (query: string, options?: Parameters<typeof searchTokens>[2]) => {
  const { matchedBy, tokens } = searchTokens(real, query, options)
  return { matchedBy, names: names(tokens) }
}
/** The tokens a search by value gives, each as its name, with `=` before it when it is exact. */
const valuedAs = (query: string, limit = 8) =>
  searchTokens(real, query, { limit }).tokens.map((token) => `${token.exact ? '=' : ''}${token.name}`)

// Every token of the tokens package whose value is a colour, a length, a number or a time is in a
// group, so it can be found by its value and be suggested in place of one. What is left is the
// typeface, the easing curve and the shadow.
test('every token with a value that can be compared is in a group', () => {
  const groups = [
    'text', 'surface', 'border', 'fill', 'overlay', 'space', 'radius', 'font-size', 'size', 'border-width', 'focus-ring',
    'line-height', 'font-weight', 'duration',
  ] as const
  for (const group of groups) expect(tokensOf(real, group).length, group).toBeGreaterThan(0)
  const grouped = new Set(names(tokensOf(real, groups)))
  expect(names(real).filter((name) => !grouped.has(name))).toEqual(['font-family-base', 'easing-standard', 'shadow-raised'])
  // And every one of them is found by the value it has.
  for (const token of tokensOf(real, groups)) {
    const exact = searchTokens(real, token.value.light, { limit: 100 }).tokens.filter((each) => each.exact)
    expect(names(exact), token.name).toContain(token.name)
  }
})

test('a search with a length in it is by value, nearest first, among every token that holds a length', () => {
  // 16px is a spacing, a radius and a font size; then come the font sizes 2px from it, then what is 8px from it.
  const nearest = ['=space-m', '=radius-l', '=font-size-m', 'font-size-l', 'font-size-s', 'space-l', 'space-s', 'radius-m']
  expect(found('16px').matchedBy).toBe('value')
  for (const query of ['16px', '1rem', '16PX', 'about 16px', 'padding: 16px;', 'something near 1.0rem?', 'Is it 16px.'])
    expect(valuedAs(query), query).toEqual(nearest)
  expect(valuedAs('15px', 2)).toEqual(['space-m', 'radius-l'])
  expect(valuedAs('999px', 1)).toEqual(['=radius-full'])
})

test('a length is found among the sizes, the border widths and the focus ring too, the exact ones first', () => {
  expect(valuedAs('1px', 4)).toEqual(['=border-width-default', 'space-2xs', 'border-width-strong', 'focus-ring-offset'])
  expect(valuedAs('2px', 3)).toEqual(['=space-2xs', '=border-width-strong', '=focus-ring-offset'])
  expect(valuedAs('3px', 1)).toEqual(['=focus-ring-width'])
  expect(valuedAs('44px', 1)).toEqual(['=size-target-min'])
  expect(valuedAs('2.75rem', 1)).toEqual(['=size-target-min'])
  expect(valuedAs('720px', 1)).toEqual(['=size-content-max'])
  expect(valuedAs('24px', 3)).toEqual(['=space-l', '=font-size-xl', '=size-control'])
})

test('a length with a sign before it is searched for without the sign', () => {
  expect(valuedAs('-4px', 2)).toEqual(['=space-xs', '=radius-s'])
  expect(valuedAs('margin: -4px', 2)).toEqual(['=space-xs', '=radius-s'])
})

test('a search with a colour in it is by value, nearest first, among every token that holds a colour', () => {
  const action = ['=color-text-action', '=color-surface-action', '=color-border-action']
  expect(found('#1f5a3b').matchedBy).toBe('value')
  for (const query of ['#1f5a3b', '#1F5A3B', 'rgb(31, 90, 59)', 'rgb(31 90 59 / 100%)', 'which token is #1f5a3b?', 'a green like hsl(148.47 48.76% 23.73%)'])
    expect(valuedAs(query, 3).map((name) => name.replace('=', '')), query).toEqual(action.map((name) => name.replace('=', '')))
  expect(valuedAs('#1f5a3b', 3)).toEqual(action)
  expect(valuedAs('#1f6f54', 1)).toEqual(['color-fill-neutral'])
  expect(valuedAs('#fff', 3)).toEqual(['=color-text-on-action', '=color-text-on-danger', '=color-surface-raised'])
  expect(valuedAs('#2b7049', 1)).toEqual(['=color-fill-neutral'])
  expect(valuedAs('#cdc9bd', 2)).toEqual(['=color-border-default', '=color-fill-track'])
})

test('the alpha of a colour counts: a colour that is partly transparent is nearest a token that is too', () => {
  expect(valuedAs('rgba(22, 21, 17, 0.6)', 2)).toEqual(['=color-overlay-backdrop', 'color-border-focus'])
  expect(valuedAs('rgb(22 21 17 / 60%)', 1)).toEqual(['=color-overlay-backdrop'])
  expect(valuedAs('#16151199', 1)).toEqual(['=color-overlay-backdrop'])
  expect(valuedAs('rgba(0, 0, 0, 0.5)', 1)).toEqual(['color-overlay-backdrop'])
  // The same colour, opaque, is the focus ring, and the backdrop is further from it than the dark text.
  expect(valuedAs('#161511', 2)).toEqual(['=color-border-focus', 'color-text-default'])
  // Among opaque tokens the alpha changes nothing in which is nearest.
  expect(names(nearestByValue(real, 'text', '#ffffff80'))).toEqual(names(nearestByValue(real, 'text', '#fff')))
})

test('a search with a number without a unit is by value, among the font weights and the line heights', () => {
  expect(found('700').matchedBy).toBe('value')
  expect(valuedAs('700', 2)).toEqual(['=font-weight-bold', 'font-weight-medium'])
  expect(valuedAs('1.5', 2)).toEqual(['=line-height-base', 'line-height-tight'])
  // A value with a unit is what is searched for when there is a bare number beside it.
  expect(valuedAs('2 columns 16px apart', 1)).toEqual(['=space-m'])
})

// A number without a unit is a count as often as it is a value: "2 columns" asks for no token of 2.
test('a number without a unit is a value only when it is alone, or with a word that says it is about that', () => {
  for (const query of ['700', ' 700 ', 'about 700', 'around 420', 'approximately 1.5', 'ca 700', 'ca. 700', 'circa 700', '~700', '~ 1.2', 'About 700?'])
    expect(found(query).matchedBy, query).toBe('value')
  expect(valuedAs('around 420', 1)).toEqual(['font-weight-regular'])
  for (const query of ['2 columns', 'font weight 420', 'line-height: 1.2', '3 cards in a row', 'heading level 2', 'a 700', '700 400'])
    expect(found(query).matchedBy, query).toBe('text')
  // The words are then what is searched for.
  expect(found('font weight 420').names.slice(0, 3)).toEqual(names(tokensOf(real, 'font-weight')))
  expect(found('2 columns').names).not.toContain('font-weight-regular')
})

// 16px is a spacing, a radius and a font size. What the search says it is for puts that one first.
test('a search with a value and words gives, of the tokens that are equally near, the ones that match a word first', () => {
  expect(valuedAs('a gap of about 16px', 3)).toEqual(['=space-m', '=radius-l', '=font-size-m'])
  expect(valuedAs('a radius of 16px', 3)).toEqual(['=radius-l', '=space-m', '=font-size-m'])
  expect(valuedAs('font size 16px', 3)).toEqual(['=font-size-m', '=space-m', '=radius-l'])
  expect(valuedAs('16px text', 1)).toEqual(['=font-size-m'])
  expect(valuedAs('border colour #cdc9bd', 2)).toEqual(['=color-border-default', '=color-fill-track'])
  expect(valuedAs('a track of #cdc9bd', 2)).toEqual(['=color-fill-track', '=color-border-default'])
  // A nearer token is before one that matches a word: the words only order what is equally near.
  expect(valuedAs('radius 15px', 3)).toEqual(['=radius-l', '=space-m', '=font-size-m'].map((name) => name.replace('=', '')))
  expect(valuedAs('font size 17px', 2)).toEqual(['font-size-l', 'font-size-m'])
  // The words that say it is about that value, and the ones that say nothing, are not words to match.
  expect(valuedAs('about 16px', 3)).toEqual(valuedAs('16px', 3))
  expect(valuedAs('around 16px', 3)).toEqual(valuedAs('16px', 3))
})

test('a search with a time in it is by value, among the durations', () => {
  expect(found('120ms')).toEqual({ matchedBy: 'value', names: ['duration-fast'] })
  expect(valuedAs('120ms')).toEqual(['=duration-fast'])
  expect(valuedAs('0.12s')).toEqual(['=duration-fast'])
  expect(valuedAs('transition in 200ms')).toEqual(['duration-fast'])
})

test('a search by value gives eight tokens unless it is told how many', () => {
  expect(found('#1f5a3b').names).toHaveLength(8)
  expect(found('16px', { limit: 2 }).names).toEqual(['space-m', 'radius-l'])
  expect(found('16px', { limit: 100 }).names).toHaveLength(
    tokensOf(real, ['space', 'radius', 'font-size', 'size', 'border-width', 'focus-ring']).length,
  )
})

test('a search by value is among the tokens of the type that is asked for', () => {
  expect(found('#1f5a3b', { type: 'color', limit: 3 }).names).toEqual(found('#1f5a3b', { limit: 3 }).names)
  expect(found('16px', { type: 'dimension', limit: 1 }).names).toEqual(['space-m'])
  expect(found('16px', { type: 'color' })).toEqual({ matchedBy: 'value', names: [] })
  expect(found('1.5', { type: 'number', limit: 5 }).names).toEqual(['line-height-base', 'line-height-tight'])
})

test('what only looks like a value is searched for as words', () => {
  // A word that ends like a unit, a size name, a number in a name or a word, a percentage, `#` and digits that are no colour.
  for (const query of ['space 2xl', 'rempx', 'a16px', 'space-2', 'h1', '50%', '4em', '#12', '#12345'])
    expect(found(query).matchedBy, query).toBe('text')
  expect(found('space 2xl').names[0]).toBe('space-2xl')
  // A token found by words does not say whether it is exact: there is no value it could be.
  for (const token of searchTokens(real, 'space 2xl').tokens) expect(token).not.toHaveProperty('exact')
})

test('a search without a value in it is by words, in the name and the description, the token with the most of them first', () => {
  // `text` is in the name of both, `subtle` in the name of the first and the description of the second.
  // After them come the tokens that have one of the two words.
  const subtle = found('subtle text', { limit: 100 })
  expect(subtle.matchedBy).toBe('text')
  expect(subtle.names.slice(0, 2)).toEqual(['color-text-subtle', 'color-text-default'])
  expect(subtle.names).toEqual(expect.arrayContaining(['color-text-danger', 'color-surface-subtle', 'font-size-m']))
  expect(found('card background').names[0]).toBe('color-surface-raised')
  expect(found('  Card,   BACKGROUND ')).toEqual(found('card background'))
  // One word of the two is enough to be found.
  expect(found('subtle zebra').names[0]).toBe('color-text-subtle')
  expect(found('subtle zebra', { limit: 100 })).toEqual(found('subtle', { limit: 100 }))
})

test('a search that has none of its words in a token finds nothing', () => {
  for (const query of ['zebra', '', ' - ', 'ext', 'ackground']) expect(found(query), query).toEqual({ matchedBy: 'text', names: [] })
})

test('the words that say nothing are not searched for', () => {
  expect(found('text for errors').names[0]).toBe('color-text-danger')
  expect(found('the text of an error').names[0]).toBe('color-text-danger')
  expect(found('text for errors', { limit: 100 })).toEqual(found('text errors', { limit: 100 }))
  // Each of them is in a description, and none of them finds it.
  expect(found('a an the for of to in on with')).toEqual({ matchedBy: 'text', names: [] })
  // Nor the words of a question, or what every answer is.
  expect(found('which token is it')).toEqual({ matchedBy: 'text', names: [] })
  expect(found('what is the text of an error', { limit: 100 })).toEqual(found('text error', { limit: 100 }))
})

test('a word of the search and a word of a token are the same when one begins with the other', () => {
  // `cards` in a description begins with `card`, and `errors` begins with the `error` of a description.
  expect(found('card', { limit: 100 }).names).toEqual(['color-surface-raised', 'color-border-default', 'space-l', 'radius-l', 'font-size-xl', 'border-width-default'])
  expect(found('cards', { limit: 100 })).toEqual(found('card', { limit: 100 }))
  expect(found('errors', { limit: 100 }).names).toEqual(['color-text-danger', 'color-surface-danger-subtle', 'color-border-danger'])
})

test('a token whose name has the words is before one that has them in its description only', () => {
  // The eight tokens of text colour are named for it. Font sizes and others only speak of text.
  expect(found('text').names).toEqual(names(tokensOf(real, 'text')))
  expect(found('text', { limit: 100 }).names).toEqual(expect.arrayContaining(['font-size-m', 'font-weight-regular']))
  expect(found('text', { limit: 100 }).names.indexOf('font-size-m')).toBeGreaterThan(7)
})

test('tokens that match equally well keep the order of the list', () => {
  expect(found('font size', { limit: 3 }).names).toEqual(['font-size-s', 'font-size-m', 'font-size-l'])
})

test('a token can be searched for by its name or its custom property', () => {
  expect(found('space-m').names[0]).toBe('space-m')
  expect(found('--vd-space-m').names[0]).toBe('space-m')
  expect(found('var(--vd-color-text-subtle)').names[0]).toBe('color-text-subtle')
})

test('a search by words is among the tokens of the type that is asked for, and gives eight unless told how many', () => {
  expect(found('text', { type: 'dimension' }).names).toEqual(['space-s', 'font-size-s', 'font-size-m', 'size-content-max'])
  expect(found('color').names).toHaveLength(8)
  expect(found('color', { limit: 2 }).names).toEqual(['color-text-default', 'color-text-subtle'])
})

test('a token is shown by its light value, a length in px', () => {
  const value = (name: string) => shownValue(valued.find((entry) => entry.name === name) as TokenEntry)
  expect(value('space-m')).toBe('16px')
  expect(value('radius-full')).toBe('999px')
  expect(value('color-text-default')).toBe('#23211c')
  expect(value('line-height-base')).toBe('1.5')
})
