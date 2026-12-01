import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, expectTypeOf, test } from 'vitest'
import { buildTokens } from '../src/build.ts'
import type { SpaceSize, TokenEntry, TokenName } from '../src/index.ts'

const out = await mkdtemp(join(tmpdir(), 'vd-tokens-'))
beforeAll(() => buildTokens(out))
afterAll(() => rm(out, { recursive: true, force: true }))

const readCss = () => readFile(join(out, 'tokens.css'), 'utf8')
const readList = async (): Promise<TokenEntry[]> =>
  JSON.parse(await readFile(join(out, 'tokens.json'), 'utf8'))

/** The declarations of one rule, as a map from custom property to value. */
function declarations(css: string, ruleStart: string): Map<string, string> {
  const from = css.indexOf(ruleStart)
  expect(from, `${ruleStart} is in the stylesheet`).toBeGreaterThanOrEqual(0)
  const open = css.indexOf('{', from + ruleStart.length - 1)
  const body = css.slice(open + 1, css.indexOf('}', open))
  return new Map([...body.matchAll(/(--vd-[a-z0-9-]+):\s*([^;]+);/g)].map(([, name, value]) => [name!, value!]))
}

test('emits every semantic token once per theme block', async () => {
  const css = await readCss()
  expect(css).toMatch(/:root\s*{[^}]*--vd-color-text-default:/)
  expect(css).toMatch(/\[data-theme="dark"\]\s*{[^}]*--vd-color-text-default:/)
  expect(css).toMatch(/@media \(prefers-color-scheme: dark\)\s*{\s*:root:not\(\[data-theme="light"\]\)\s*{[^}]*--vd-color-text-default:/)
})

test('never emits a primitive', async () => {
  const css = await readCss()
  expect(css).not.toMatch(/--vd-(primitive|green|amber|grey)-/)
})

test('dark blocks contain only tokens whose value differs', async () => {
  const css = await readCss()
  const dark = css.slice(css.indexOf('[data-theme="dark"]'))
  expect(dark).not.toContain('--vd-space-m')

  const light = declarations(css, ':root {')
  const forced = declarations(css, '[data-theme="dark"] {')
  expect(forced.size).toBeGreaterThan(0)
  for (const [name, value] of forced) expect(value, name).not.toBe(light.get(name))
})

test('the system setting and the forced theme give the same dark values', async () => {
  const css = await readCss()
  const forced = declarations(css, '[data-theme="dark"] {')
  const system = declarations(css, ':root:not([data-theme="light"]) {')
  expect([...system]).toEqual([...forced])
})

test('token list matches the CSS', async () => {
  const list = await readList()
  const css = await readCss()
  for (const t of list) {
    expect(t.cssVar).toBe(`--vd-${t.name}`)
    expect(t.description.length).toBeGreaterThan(10)
    expect(css).toContain(`${t.cssVar}: ${t.value.light};`)
  }
  expect(list.find(t => t.name === 'space-m')?.value).toEqual({ light: '1rem', dark: '1rem' })
})

test('token list holds the dark value of every token the dark theme changes', async () => {
  const list = await readList()
  const css = await readCss()
  const light = declarations(css, ':root {')
  const dark = declarations(css, '[data-theme="dark"] {')
  expect([...light.keys()]).toEqual(list.map(t => t.cssVar))
  for (const t of list) expect(t.value.dark, t.name).toBe(dark.get(t.cssVar) ?? t.value.light)
  expect(list.find(t => t.name === 'color-text-default')?.value.dark).not.toBe(
    list.find(t => t.name === 'color-text-default')?.value.light,
  )
})

test('the semantic tokens are the ones the system names, with their fixed values', async () => {
  const list = await readList()
  const fixed = Object.fromEntries(
    list.filter(t => t.type !== 'color').map(t => [t.name, t.value.light]),
  )
  expect(list.filter(t => t.type === 'color').map(t => t.name)).toEqual([
    'color-text-default', 'color-text-subtle', 'color-text-action', 'color-text-on-action',
    'color-text-on-danger', 'color-text-danger', 'color-text-success', 'color-text-warning',
    'color-surface-default', 'color-surface-raised', 'color-surface-subtle', 'color-surface-action',
    'color-surface-action-hover', 'color-surface-action-active', 'color-surface-danger',
    'color-surface-danger-hover', 'color-surface-info-subtle', 'color-surface-success-subtle',
    'color-surface-warning-subtle', 'color-surface-danger-subtle',
    'color-border-default', 'color-border-strong', 'color-border-action', 'color-border-danger',
    'color-border-info', 'color-border-success', 'color-border-warning', 'color-border-focus',
    'color-fill-track', 'color-fill-neutral', 'color-fill-warning', 'color-fill-danger',
    'color-overlay-backdrop',
  ])
  expect(fixed).toMatchObject({
    'space-2xs': '0.125rem', 'space-xs': '0.25rem', 'space-s': '0.5rem', 'space-m': '1rem',
    'space-l': '1.5rem', 'space-xl': '2rem', 'space-2xl': '3rem', 'space-3xl': '4rem',
    'radius-s': '0.25rem', 'radius-m': '0.5rem', 'radius-l': '1rem', 'radius-full': '999px',
    'font-size-s': '0.875rem', 'font-size-m': '1rem', 'font-size-l': '1.125rem',
    'font-size-xl': '1.5rem', 'font-size-2xl': '2rem', 'font-size-3xl': '2.5rem',
    'font-weight-regular': '400', 'font-weight-medium': '500', 'font-weight-bold': '700',
    'line-height-tight': '1.2', 'line-height-base': '1.5',
    'size-target-min': '2.75rem', 'size-control': '1.5rem', 'size-content-max': '45rem',
    'border-width-default': '1px', 'border-width-strong': '2px',
    'focus-ring-width': '3px', 'focus-ring-offset': '2px',
    'duration-fast': '120ms',
  })
  expect(Object.keys(fixed).sort()).toEqual([
    'border-width-default', 'border-width-strong', 'duration-fast', 'easing-standard',
    'focus-ring-offset', 'focus-ring-width', 'font-family-base', 'font-size-2xl', 'font-size-3xl',
    'font-size-l', 'font-size-m', 'font-size-s', 'font-size-xl', 'font-weight-bold',
    'font-weight-medium', 'font-weight-regular', 'line-height-base', 'line-height-tight',
    'radius-full', 'radius-l', 'radius-m', 'radius-s', 'shadow-raised', 'size-content-max',
    'size-control', 'size-target-min', 'space-2xl', 'space-2xs', 'space-3xl', 'space-l', 'space-m',
    'space-s', 'space-xl', 'space-xs',
  ])
})

test('only colours and the shadow change with the theme', async () => {
  const list = await readList()
  const changed = list.filter(t => t.value.light !== t.value.dark)
  expect(changed.filter(t => t.type !== 'color').map(t => t.name)).toEqual(['shadow-raised'])
})

test('the space sizes are the sizes of the space tokens', () => {
  type SizeOf<Name> = Name extends `space-${infer Size}` ? Size : never
  expectTypeOf<SpaceSize>().toEqualTypeOf<SizeOf<TokenName>>()
})
