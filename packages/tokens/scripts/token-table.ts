import type { TokenEntry } from '../src/types.ts'

// The table of tokens in the README: one row for each token, written from the token list the
// build generates. It stands between two marker comments, so the rest of the README is written
// by hand and stays as it is when the table is written again.

const START = '<!-- tokens:start -->'
const END = '<!-- tokens:end -->'

/** A text as the cell of a table: a vertical bar would end the cell, and a line break the row. */
const cell = (text: string): string => text.replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ')

/** The table: for every token its custom property, its value in the light theme and in the dark, and what it is for. */
export function tokenTable(tokens: readonly TokenEntry[]): string {
  return [
    '| Custom property | Light | Dark | What it is for |',
    '| --- | --- | --- | --- |',
    ...tokens.map((token) => `| \`${token.cssVar}\` | \`${cell(token.value.light)}\` | \`${cell(token.value.dark)}\` | ${cell(token.description)} |`),
  ].join('\n')
}

/** The README with this table between its two markers, and everything outside them as it was. */
export function withTokenTable(readme: string, table: string): string {
  const start = readme.indexOf(START)
  const end = readme.indexOf(END)
  if (start === -1 || end < start) throw new Error(`The README has no place for the table of tokens: it needs a line \`${START}\` and, after it, a line \`${END}\`.`)
  return `${readme.slice(0, start + START.length)}\n${table}\n${readme.slice(end)}`
}
