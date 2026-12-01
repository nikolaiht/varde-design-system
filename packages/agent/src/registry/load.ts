import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { reasonOf } from './reason.ts'
import { RegistrySchema } from './schema.ts'
import type { Registry } from './schema.ts'

// Reads the registry the build wrote, and tells when it describes another version of the
// components than the one an application has installed.

/**
 * `dist/registry.json` of this package. This module is two directories into the package both as
 * source, in `src/registry/`, and compiled, in `dist/registry/`, so the one path serves both.
 */
const BUILT_REGISTRY = fileURLToPath(new URL('../../dist/registry.json', import.meta.url))

/**
 * The registry of the components. It is read from the file the build of this package wrote, or
 * from `file`, and checked against the schema, so what is returned is a registry or nothing is.
 */
export function loadRegistry(file: string = BUILT_REGISTRY): Registry {
  if (!existsSync(file))
    throw new Error(`There is no registry at ${file}, so the package is incomplete. Reinstall \`@varde/agent\`.`)
  let json: unknown
  try {
    json = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`${file} is not valid JSON: ${reasonOf(error)}`, { cause: error })
  }
  const parsed = RegistrySchema.safeParse(json)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    throw new Error(`${file} is not a registry this version of @varde/agent reads:\n${issues.join('\n')}`)
  }
  return parsed.data
}

/**
 * The version of `@varde/vue` that code in the directory `from` gets when it imports the package,
 * or `undefined` when it is not installed there. The manifest is looked for in the `node_modules`
 * of `from` and of each directory above it, nearest first, which is where an import looks. It is
 * not resolved by name: the package does not export its `package.json`, and a resolver also
 * searches the directories of `NODE_PATH`, which are not the application's.
 */
function installedVersion(from: string): string | undefined {
  for (let directory = resolve(from); ; directory = dirname(directory)) {
    const manifest = join(directory, 'node_modules/@varde/vue/package.json')
    if (existsSync(manifest)) {
      const { version } = JSON.parse(readFileSync(manifest, 'utf8')) as { version?: unknown }
      return typeof version === 'string' ? version : undefined
    }
    if (directory === dirname(directory)) return undefined
  }
}

/**
 * A one-sentence warning when the registry describes another version of `@varde/vue` than the one
 * installed for the directory `from`. `undefined` when the versions are the same, and when
 * `@varde/vue` is not installed there. It does not say where the directory is: it is read by an
 * agent and printed where a build is logged, and the path is of the machine it was said on.
 */
export function versionMismatch(registry: Registry, from: string): string | undefined {
  const installed = installedVersion(from)
  if (installed === undefined || installed === registry.package.version) return undefined
  return `This registry describes @varde/vue ${registry.package.version} and ${installed} is installed, so a component may differ from what is said about it here.`
}
