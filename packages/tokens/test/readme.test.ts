import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'
import { tokenTable, withTokenTable } from '../scripts/token-table.ts'
import { tokens } from '../src/index.ts'

// The README is what a person who installs the package reads. Its table of tokens is written by
// `pnpm run readme` from the tokens the build generates, between two marker comments, and the
// rest of it is written by hand.

const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const START = '<!-- tokens:start -->'
const END = '<!-- tokens:end -->'

test('the table in the README is the one the built tokens give: run `pnpm --filter @varde/tokens run readme` when it is not', async () => {
  const readme = await read('README.md')
  expect(readme.split(START)).toHaveLength(2)
  expect(readme.split(END)).toHaveLength(2)
  expect(readme).toBe(withTokenTable(readme, tokenTable(tokens)))
})

test('the table has a row for every token: its custom property, its value in each theme and what it is for', () => {
  const rows = tokenTable(tokens).split('\n')
  expect(rows[0]).toBe('| Custom property | Light | Dark | What it is for |')
  expect(rows[1]).toBe('| --- | --- | --- | --- |')
  expect(rows).toHaveLength(tokens.length + 2)
  for (const [index, token] of tokens.entries()) {
    const cells = rows[index + 2]!.split(' | ')
    expect(cells[0], token.name).toBe(`| \`${token.cssVar}\``)
    expect(cells[1], token.name).toBe(`\`${token.value.light}\``)
    expect(cells[2], token.name).toBe(`\`${token.value.dark}\``)
    expect(cells[3], token.name).toBe(`${token.description} |`)
  }
})

test('a new table replaces the old one and leaves what is written by hand as it is', () => {
  const readme = `# Tittel\n\nTekst før.\n\n${START}\ngammel tabell\n${END}\n\nTekst etter.\n`
  expect(withTokenTable(readme, 'ny tabell')).toBe(`# Tittel\n\nTekst før.\n\n${START}\nny tabell\n${END}\n\nTekst etter.\n`)
  expect(withTokenTable(withTokenTable(readme, 'ny tabell'), 'ny tabell')).toBe(withTokenTable(readme, 'ny tabell'))
  expect(() => withTokenTable('# Tittel\n', 'ny tabell')).toThrow(/tokens:start/)
})

test('the README says how the stylesheets are loaded and how a theme is chosen', async () => {
  const readme = await read('README.md')
  for (const part of [`import '@varde/tokens/tokens.css'`, `import '@varde/tokens/base.css'`, 'data-theme="dark"', 'data-theme="light"', 'prefers-color-scheme', '--vd-'])
    expect(readme, part).toContain(part)
})

test('the README is for people: it says nothing of coding agents or of what is built for them', async () => {
  expect(await read('README.md')).not.toMatch(/\bagents?\b|\bMCP\b|guardrail|\bLLM\b|\bAI\b|Claude/i)
})

test('the package ships its README', async () => {
  const manifest = JSON.parse(await read('package.json')) as { files: string[]; scripts: Record<string, string> }
  expect(manifest.files).toContain('README.md')
  // Written from tokens that have just been built from their sources.
  expect(manifest.scripts.readme).toBe('pnpm run tokens && node scripts/readme.ts')
})
