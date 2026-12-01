// Builds into `dist/` the registry of the components of `@varde/vue`, and the JSON Schema of it.
// The components are read from their sources in `packages/vue`, each with the meta file beside
// it, and the version is the one in that package's manifest. It runs after `tsc` in
// `pnpm run build`, which leaves `dist/` in place.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as z from 'zod'
import { buildRegistry, RegistryError } from '../src/registry/build.ts'
import { RegistrySchema } from '../src/registry/schema.ts'

const OUT_DIR = fileURLToPath(new URL('../dist', import.meta.url))
const VUE_PACKAGE = fileURLToPath(new URL('../../vue', import.meta.url))

const { version } = JSON.parse(await readFile(join(VUE_PACKAGE, 'package.json'), 'utf8')) as { version: string }

try {
  const registry = await buildRegistry({
    componentsDir: join(VUE_PACKAGE, 'src/components'),
    tsconfig: join(VUE_PACKAGE, 'tsconfig.json'),
    version,
  })
  await mkdir(OUT_DIR, { recursive: true })
  await writeFile(join(OUT_DIR, 'registry.json'), `${JSON.stringify(registry, null, 2)}\n`)
  await writeFile(join(OUT_DIR, 'registry.schema.json'), `${JSON.stringify(z.toJSONSchema(RegistrySchema), null, 2)}\n`)
} catch (error) {
  if (!(error instanceof RegistryError)) throw error
  // Every problem on a line of its own, without the stack: where the build stopped is not where the problem is.
  console.error(error.message)
  // A problem that was thrown is another matter: its stack says where, so it is printed in full.
  if (error.cause !== undefined) console.error(error.cause)
  process.exitCode = 1
}
