// These tests read `dist/`, which `pnpm run tokens` writes before the test run starts.
import { readFile, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { tokens } from '../src/index.ts'
import type { TokenName } from '../src/index.ts'
import { pairings } from '../src/pairings.ts'

const file = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url))
const read = (path: string) => readFile(file(path), 'utf8')

const themes = ['light', 'dark'] as const
const byName = new Map<string, (typeof tokens)[number]>(tokens.map(t => [t.name, t]))
const value = (name: TokenName, theme: (typeof themes)[number]) => byName.get(name)!.value[theme]
const named = (prefix: string) => tokens.map(t => t.name).filter(name => name.startsWith(prefix))

/** The body of every `@font-face` rule in a stylesheet. */
const fontFaces = (css: string) => [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, body]) => body!)

// --- The token stylesheet ---

test('every custom property in tokens.css, in all three blocks, is a token in the list', async () => {
  const css = await read('dist/tokens.css')
  const properties = css.match(/(?<![\w-])--[\w-]+/g) ?? []
  const cssVars = new Set<string>(tokens.map(t => t.cssVar))
  // 67 in `:root`, and the tokens the dark theme changes, twice.
  expect(properties.length).toBeGreaterThan(tokens.length)
  for (const property of properties) expect(cssVars.has(property), property).toBe(true)
})

// --- Colours that are seen together are not the same colour ---

for (const theme of themes) {
  test(`${theme}: the focus ring is not the colour of any other border`, () => {
    const focus = value('color-border-focus', theme)
    const others = named('color-border-').filter(name => name !== 'color-border-focus')
    expect(others).toEqual(expect.arrayContaining([
      'color-border-danger', 'color-border-info', 'color-border-success', 'color-border-warning',
    ]))
    for (const name of others) expect(value(name, theme), name).not.toBe(focus)
  })

  test(`${theme}: text colours that are used on the same surface are told apart`, () => {
    const surfaces = new Set(pairings.map(p => p.background))
    for (const surface of surfaces) {
      const texts = pairings
        .filter(p => p.background === surface && p.foreground.startsWith('color-text-'))
        .map(p => p.foreground)
      const colours = texts.map(name => value(name, theme))
      expect(new Set(colours).size, `${texts.join(', ')} on ${surface}`).toBe(colours.length)
    }
    expect(value('color-text-success', theme)).not.toBe(value('color-text-action', theme))
  })

  test(`${theme}: no two surfaces are the same colour`, () => {
    const surfaces = named('color-surface-')
    const colours = surfaces.map(name => value(name, theme))
    expect(new Set(colours).size, surfaces.map((name, i) => `${name} ${colours[i]}`).join(', ')).toBe(colours.length)
    expect(value('color-surface-info-subtle', theme)).not.toBe(value('color-surface-subtle', theme))
  })

  test(`${theme}: the meter track is not the colour of a surface it can sit on`, () => {
    const track = value('color-fill-track', theme)
    const surfaces = named('color-surface-').filter(name => !/-(action|danger)(-hover|-active)?$/.test(name))
    expect(surfaces).toHaveLength(7)
    for (const name of surfaces) expect(value(name, theme), name).not.toBe(track)
  })
}

// --- The base stylesheet ---

test('base.css uses only tokens that exist', async () => {
  const css = await read('src/base.css')
  const used = [...css.matchAll(/var\(--vd-([a-z0-9-]+)\)/g)].map(([, name]) => name!)
  expect(used.length).toBeGreaterThan(0)
  for (const name of used) expect(tokens.some(t => t.name === name), name).toBe(true)
  // Every `var()` is a `--vd-` token: nothing is read from a property the system does not define.
  expect(css.match(/var\(/g)).toHaveLength(used.length)
})

test('base.css has no hard-coded colours', async () => {
  const css = (await read('src/base.css')).replace(/@font-face\s*{[^}]*}/g, '')
  expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i)
})

test('base.css styles the plain elements it promises', async () => {
  const css = (await read('src/base.css')).replace(/\/\*[\s\S]*?\*\//g, '')
  const selectors = [...css.matchAll(/(?:^|})\s*([^{}@]+?)\s*{/g)].flatMap(([, list]) => list!.split(/\s*,\s*/))
  for (const selector of ['body', 'a', 'ul', 'ol', 'table', 'th', 'td', ':focus-visible'])
    expect(selectors, selector).toContain(selector)
})

test('base.css tells the browser which colour scheme each theme is', async () => {
  const css = (await read('src/base.css')).replace(/\s+/g, ' ')
  expect(css).toContain(':root { color-scheme: light dark; }')
  expect(css).toContain(':root[data-theme="light"] { color-scheme: light; }')
  expect(css).toContain('[data-theme="dark"] { color-scheme: dark; }')
})

test('the build ships base.css unchanged, and the package exports it', async () => {
  expect(await read('dist/base.css')).toBe(await read('src/base.css'))
  expect(createRequire(import.meta.url).resolve('@varde/tokens/base.css')).toBe(file('dist/base.css'))
})

test('font-family-base names the typeface that base.css loads, then system fonts', async () => {
  const families = byName.get('font-family-base')!.value.light.split(/\s*,\s*/)
  const faces = fontFaces(await read('dist/base.css'))
  expect(faces.length).toBeGreaterThan(0)
  for (const face of faces) expect(face).toContain(`font-family: ${families[0]};`)
  expect(families.length).toBeGreaterThan(1)
  expect(families.at(-1)).toBe('sans-serif')
})

// Varde's typeface is its own choice, and the list ends in the system's sans-serif and names no
// typeface of an existing brand.
test('the typeface is Atkinson Hyperlegible Next', () => {
  expect(byName.get('font-family-base')!.value.light.split(/\s*,\s*/)[0]).toMatch(/Atkinson Hyperlegible Next/)
})

test('the typeface covers the weights and styles the system uses', async () => {
  const faces = fontFaces(await read('dist/base.css'))
  const weights = named('font-weight-').map(name => Number(value(name, 'light')))
  expect(weights).toHaveLength(3)
  for (const face of faces) {
    const [, from, to] = face.match(/font-weight:\s*(\d+)\s+(\d+);/) ?? []
    for (const weight of weights) {
      expect(weight, face).toBeGreaterThanOrEqual(Number(from))
      expect(weight, face).toBeLessThanOrEqual(Number(to))
    }
  }
  expect(faces.some(face => face.includes('font-style: normal;'))).toBe(true)
  expect(faces.some(face => face.includes('font-style: italic;'))).toBe(true)
})

test('every font file base.css names is shipped beside it, with its licence', async () => {
  const css = await read('dist/base.css')
  const urls = [...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map(([, url]) => url!)
  expect(urls.length).toBeGreaterThan(0)
  for (const url of urls) {
    // A path inside the package, so that the file is found wherever the package is installed.
    expect(url).toMatch(/^\.\/fonts\/[a-z0-9-]+\.woff2$/)
    expect((await stat(file(`dist/${url}`))).size, url).toBeGreaterThan(0)
  }
  // No stylesheet or file is fetched from anywhere else.
  expect(css).not.toMatch(/@import|https?:|\/\//)
  expect(await read('dist/fonts/LICENSE')).toContain('SIL OPEN FONT LICENSE Version 1.1')
})
