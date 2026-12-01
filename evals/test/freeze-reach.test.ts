import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { freezeHashes } from '../src/freeze.ts'
import { TASKS } from '../tasks/index.ts'

// The freeze holds every file of this repository that the scorer or the runner is made of: the
// files of the two, and every file they import, and the files those import. A file that one of
// them reaches and that is in neither group could change what scores, or what an agent meets,
// without the hash of either group saying so. The imports are read from the source.

const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url))

/** Where the walk begins: every file of the scorer, and every file of the runner. */
const ROOTS = ['evals/src/scorer', 'evals/src/runner']

/** An import of a path that is written out: `from '…'`, `import '…'` and `import('…')`. */
const WRITTEN_OUT = /(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g

/** An import of a path that is put together when it is run. */
const PUT_TOGETHER = /\bimport\(\s*`([^`]+)`/g

const fromRepository = (file: string): string => relative(REPOSITORY, file).split(sep).join('/')

async function filesUnder(directory: string): Promise<string[]> {
  const entries = await readdir(join(REPOSITORY, directory), { recursive: true, withFileTypes: true })
  return entries.filter((entry) => entry.isFile()).map((entry) => fromRepository(join(entry.parentPath, entry.name)))
}

/** Every file of the repository that these files reach through their imports, themselves among them, and every import that is put together when it is run. */
async function reachedFrom(roots: string[]): Promise<{ files: Set<string>; putTogether: { file: string; path: string }[] }> {
  const files = new Set<string>()
  const putTogether: { file: string; path: string }[] = []
  const queue = [...roots]
  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    if (files.has(file)) continue
    files.add(file)
    const source = await readFile(join(REPOSITORY, file), 'utf8')
    for (const [, path = ''] of source.matchAll(PUT_TOGETHER)) putTogether.push({ file, path })
    for (const [, path = ''] of source.matchAll(WRITTEN_OUT)) {
      // A package, or a part of Node: its version is in the lockfile of the repository, which is frozen.
      if (!path.startsWith('.')) continue
      const imported = fromRepository(resolve(dirname(join(REPOSITORY, file)), path))
      expect(imported.startsWith('..'), `${file} imports ${path}, which is outside the repository`).toBe(false)
      queue.push(imported)
    }
  }
  return { files, putTogether }
}

test('every file of the repository that the scorer or the runner reaches through its imports is frozen, in one group or the other', async () => {
  const roots = (await Promise.all(ROOTS.map(filesUnder))).flat()
  expect(roots.length).toBeGreaterThan(20)
  const { files, putTogether } = await reachedFrom(roots)
  const frozen = await freezeHashes()
  const inAGroup = new Set([...Object.keys(frozen.agentFacing.files), ...Object.keys(frozen.scoring.files)])

  expect([...files].filter((file) => !inAGroup.has(file)).sort()).toEqual([])
  // The walk went somewhere: beyond the two directories, and out of the package.
  for (const file of ['evals/src/store.ts', 'evals/src/snapshot.ts', 'evals/src/tarball.ts', 'evals/src/workspace.ts', 'evals/src/freeze.ts', 'evals/src/tasks.ts', 'evals/src/arms.ts', 'evals/tasks/index.ts', 'packages/vue/e2e/checks.ts']) expect(files, file).toContain(file)

  // One import cannot be followed, since its path is put together when it is run: the checks of a
  // task, by its id. Those files are frozen by name, for every task.
  expect(putTogether).toEqual([{ file: 'evals/src/tasks.ts', path: '../tasks/${id}/acceptance.ts' }])
  for (const { id } of TASKS) expect(inAGroup, id).toContain(`evals/tasks/${id}/acceptance.ts`)
})

test('no file is in both groups: a change is followed by a new round, or by scoring again, and it is told which by where the file is', async () => {
  const frozen = await freezeHashes()
  expect(Object.keys(frozen.agentFacing.files).filter((path) => path in frozen.scoring.files)).toEqual([])
})
