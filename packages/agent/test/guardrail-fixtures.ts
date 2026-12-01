import type { TokenEntry, TokenType } from '@varde/tokens'

// A short list of tokens with the names and the kinds of value the tokens package has, for the
// tests of what is nearest to a value. The values are small enough to work the answers out by hand.

function token(name: string, type: TokenType, value: string): TokenEntry {
  return { name, cssVar: `--vd-${name}`, type, description: `The ${name} token.`, value: { light: value, dark: value } }
}

export const tokens: TokenEntry[] = [
  token('color-text-default', 'color', '#23211c'),
  token('color-text-subtle', 'color', '#676257'),
  token('color-text-on-action', 'color', '#ffffff'),
  token('color-text-on-danger', 'color', '#ffffff'),
  token('color-surface-default', 'color', '#f8f7f3'),
  token('color-surface-raised', 'color', '#ffffff'),
  token('color-surface-action', 'color', '#1f5a3b'),
  token('color-border-default', 'color', '#cdc9bd'),
  token('color-border-strong', 'color', '#858073'),
  token('color-border-action', 'color', '#1f5a3b'),
  token('color-fill-neutral', 'color', '#2b7049'),
  token('color-overlay-backdrop', 'color', 'rgba(22, 21, 17, 0.6)'),
  token('space-2xs', 'dimension', '0.125rem'),
  token('space-xs', 'dimension', '0.25rem'),
  token('space-s', 'dimension', '0.5rem'),
  token('space-m', 'dimension', '1rem'),
  token('space-l', 'dimension', '1.5rem'),
  token('radius-s', 'dimension', '0.25rem'),
  token('radius-m', 'dimension', '0.5rem'),
  token('radius-full', 'dimension', '999px'),
  token('font-size-s', 'dimension', '0.875rem'),
  token('font-size-m', 'dimension', '1rem'),
  token('font-size-l', 'dimension', '1.125rem'),
  token('font-weight-regular', 'fontWeight', '400'),
  token('font-weight-medium', 'fontWeight', '500'),
  token('font-weight-bold', 'fontWeight', '700'),
  token('line-height-tight', 'number', '1.2'),
  token('line-height-base', 'number', '1.5'),
  token('border-width-default', 'dimension', '1px'),
]

/** A component with nothing but the given style block. */
export function block(css: string, attributes = ' scoped'): string {
  return `<template>\n  <p>Hei</p>\n</template>\n\n<style${attributes}>\n${css}\n</style>\n`
}

/** A component with nothing but a paragraph that has the given attributes. */
export function paragraph(attributes: string): string {
  return `<template>\n  <p ${attributes}>Hei</p>\n</template>\n`
}

/**
 * Where `text` is in `code`, as a problem states its place: lines and columns counted from 1, the
 * end after the last character. `nth` picks among several occurrences, the first being 0.
 */
export function at(code: string, text: string, nth = 0): { line: number; column: number; endLine: number; endColumn: number } {
  let index = -1
  for (let found = 0; found <= nth; found++) {
    index = code.indexOf(text, index + 1)
    if (index === -1) throw new Error(`"${text}" is not in the code ${nth + 1} times.`)
  }
  const place = (offset: number) => {
    const before = code.slice(0, offset).split('\n')
    return { line: before.length, column: (before.at(-1) ?? '').length + 1 }
  }
  const start = place(index)
  const end = place(index + text.length)
  return { line: start.line, column: start.column, endLine: end.line, endColumn: end.column }
}
