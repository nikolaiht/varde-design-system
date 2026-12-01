// Builds into `dist/` everything the package ships that is not compiled TypeScript: the tokens,
// the base stylesheet, and the font files that stylesheet loads. The token build also writes
// `src/generated.ts`, which the tests, the type check and the compiled package all import.
//
// With `--clean` the output directory is emptied first, so nothing from an earlier build is left
// in what the package ships. That takes the compiled TypeScript with it, so only `pnpm run build`
// passes the flag: it compiles the TypeScript again. Without it the files are written over the
// ones that are there, and the compiled TypeScript stays where another package is reading it.
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { buildTokens } from '../src/build.ts'

const { values, positionals } = parseArgs({ options: { clean: { type: 'boolean', default: false } }, allowPositionals: true })

// `dist`, or the directory given as an argument, which is how the test runs the script.
const OUT_DIR = positionals[0] ?? 'dist'
const FONT_DIR = 'fonts'
const FONT_PACKAGE = '@fontsource-variable/atkinson-hyperlegible-next'

const baseStylesheet = fileURLToPath(new URL('../src/base.css', import.meta.url))
const inFontPackage = (path: string) => fileURLToPath(import.meta.resolve(`${FONT_PACKAGE}/${path}`))

/**
 * Copies the base stylesheet, and beside it every font file the stylesheet names and the licence
 * the typeface is distributed under. The stylesheet refers to the fonts by a relative path, so
 * the package serves them itself wherever it is installed.
 */
async function copyBaseStyles(outDir: string): Promise<void> {
  const css = await readFile(baseStylesheet, 'utf8')
  const fontDir = join(outDir, FONT_DIR)
  await mkdir(fontDir, { recursive: true })
  for (const [, name] of css.matchAll(new RegExp(`url\\('\\./${FONT_DIR}/([^']+)'\\)`, 'g')))
    await copyFile(inFontPackage(`files/${name}`), join(fontDir, name!))
  await copyFile(inFontPackage('LICENSE'), join(fontDir, 'LICENSE'))
  await copyFile(baseStylesheet, join(outDir, 'base.css'))
}

if (values.clean) await rm(OUT_DIR, { recursive: true, force: true })
await buildTokens(OUT_DIR)
await copyBaseStyles(OUT_DIR)
