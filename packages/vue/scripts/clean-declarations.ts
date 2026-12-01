import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// `vue-tsc` copies a side-effect import into the declaration of the file it is in, so
// `dist/index.d.ts` would import `./internal/shared.css`, a file that is not published: its rules
// are in `dist/style.css`. This removes every stylesheet import from the emitted declarations.
// It runs as the last step of `pnpm run build`.

const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const STYLESHEET_IMPORT = /^import\s+['"][^'"]+\.css['"];?\r?\n/gm

const entries = await readdir(DIST, { recursive: true })
for (const entry of entries) {
  if (!entry.endsWith('.d.ts')) continue
  const path = join(DIST, entry)
  const text = await readFile(path, 'utf8')
  const cleaned = text.replace(STYLESHEET_IMPORT, '')
  if (cleaned !== text) await writeFile(path, cleaned)
}
