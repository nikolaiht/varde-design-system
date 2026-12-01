// Writes the table of tokens in `README.md` again, from the token list the build generated:
// `pnpm run readme`. Run it when a token is added, removed or changed. A test compares the table
// in the README with the tokens, so a README that was not written again fails there.
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { tokens } from '../src/generated.ts'
import { tokenTable, withTokenTable } from './token-table.ts'

const README = fileURLToPath(new URL('../README.md', import.meta.url))

await writeFile(README, withTokenTable(await readFile(README, 'utf8'), tokenTable(tokens)))
