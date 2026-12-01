import { tokens } from '@varde/tokens'
import type { TokenEntry } from '@varde/tokens'

/** A group of tokens under one heading. */
export interface TokenGroup {
  title: string
  tokens: TokenEntry[]
}

/** The headings, each with the beginnings of the names of the tokens under it. */
const GROUPS: { title: string; prefixes: string[] }[] = [
  { title: 'Text colours', prefixes: ['color-text-'] },
  { title: 'Surface colours', prefixes: ['color-surface-'] },
  { title: 'Border colours', prefixes: ['color-border-'] },
  { title: 'Fill and overlay colours', prefixes: ['color-fill-', 'color-overlay-'] },
  { title: 'Spacing', prefixes: ['space-'] },
  { title: 'Radius', prefixes: ['radius-'] },
  { title: 'Typography', prefixes: ['font-', 'line-height-'] },
  { title: 'Sizes and borders', prefixes: ['size-', 'border-width-', 'focus-ring-'] },
  { title: 'Motion and elevation', prefixes: ['duration-', 'easing-', 'shadow-'] },
]

/**
 * Every token of `@varde/tokens`, under a heading, in the order of the package. A token that
 * belongs under none of the headings is under `Other`, so a token added to the package is on the
 * page before anyone has decided where it goes.
 */
export function tokenGroups(): TokenGroup[] {
  const all: readonly TokenEntry[] = tokens
  const grouped = GROUPS.map(({ title, prefixes }) => ({
    title,
    tokens: all.filter((token) => prefixes.some((prefix) => token.name.startsWith(prefix))),
  }))
  const placed = new Set(grouped.flatMap((group) => group.tokens))
  const other = all.filter((token) => !placed.has(token))
  return [...grouped, { title: 'Other', tokens: other }].filter((group) => group.tokens.length > 0)
}
