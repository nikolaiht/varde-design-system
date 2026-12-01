import { execFile } from 'node:child_process'
import { access, cp, lstat, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { ARMS } from '../src/arms.ts'
import { createSnapshot, readSnapshot } from '../src/snapshot.ts'
import type { Snapshot } from '../src/snapshot.ts'
import { createWorkspace, workspaceEnv } from '../src/workspace.ts'

// Workspaces as an agent and the scorer get them: the starter with a snapshot installed, outside
// the repository. Every test that installs is in this file, and they share one snapshot and one
// workspace of each kind. The packages are built before these tests run: `pnpm build` at the root.

const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]$/, '')
const EVALS = fileURLToPath(new URL('..', import.meta.url))
const STARTER = fileURLToPath(new URL('../starter', import.meta.url))
const TASKS = fileURLToPath(new URL('fixtures/tasks', import.meta.url))
const FILES = fileURLToPath(new URL('fixtures/files', import.meta.url))
const TASK = 'eksempel'

interface Workspace {
  dir: string
  hash: string
}

let root: string
let snapshot: Snapshot
let baseline: Workspace
let agentLayer: Workspace
let scoring: Workspace

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-workspace-'))
  snapshot = await createSnapshot(join(root, 'snapshot'), { tasksDir: TASKS })
  // One after the other: no two installs at once.
  baseline = await createWorkspace({ dir: join(root, 'baseline'), snapshot, arm: 'baseline', task: TASK })
  agentLayer = await createWorkspace({ dir: join(root, 'agent-layer'), snapshot, arm: 'agent-layer', task: TASK })
  scoring = await createWorkspace({ dir: join(root, 'scoring'), snapshot, arm: 'scoring', task: TASK, files: FILES })
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  )

/** Every file of a workspace outside `node_modules`, as a path from it with forward slashes, with its text. */
async function filesOf(dir: string): Promise<Map<string, string>> {
  const files = new Map<string, string>()
  const walk = async (directory: string): Promise<void> => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') await walk(path)
      } else {
        files.set(relative(dir, path).split(sep).join('/'), await readFile(path, 'latin1'))
      }
    }
  }
  await walk(dir)
  return files
}

/** Whether a file was written by a script of the workspace, which the tests here run, and not when the workspace was made. */
const built = (path: string) => path.startsWith('.nuxt/') || path.startsWith('.output/')

interface Manifest {
  scripts: Record<string, string>
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
}

const manifestOf = async (workspace: Workspace) => JSON.parse(await readFile(join(workspace.dir, 'package.json'), 'utf8')) as Manifest

/** A script of a workspace, run as an agent or the scorer runs it: how it ended, and what it said. */
function script(workspace: Workspace, name: string): Promise<{ code: number; output: string }> {
  return new Promise((resolve) => {
    execFile('pnpm', [name], { cwd: workspace.dir, env: workspaceEnv(), maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, output: `${stdout}${stderr}` })
    })
  })
}

test('the arms are the baseline and the agent layer, and differ in the agent package and what it sets up', () => {
  expect(ARMS).toEqual({
    baseline: { id: 'baseline', packages: ['tokens', 'vue'], init: false, extraScripts: [], mcpTools: false },
    'agent-layer': { id: 'agent-layer', packages: ['tokens', 'vue', 'agent'], init: true, extraScripts: ['varde:check'], mcpTools: true },
  })
})

describe('a baseline workspace', () => {
  test('has nothing of the agent layer', async () => {
    for (const path of ['AGENTS.md', '.claude', '.mcp.json', 'node_modules/@varde/agent', 'node_modules/.bin/varde']) expect(await exists(join(baseline.dir, path)), path).toBe(false)
    const manifest = await manifestOf(baseline)
    expect(Object.keys(manifest.scripts)).toEqual(['typecheck', 'lint', 'build'])
    expect(JSON.stringify(manifest)).not.toContain('@varde/agent')
    expect([...(await filesOf(baseline.dir)).keys()].filter((path) => path.includes('agent'))).toEqual([])
  })

  test('has the components and the tokens installed from the tarballs, with the README for people', async () => {
    const manifest = await manifestOf(baseline)
    expect(manifest.dependencies['@varde/tokens']).toBe(`file:vendor/${snapshot.tarballs.tokens}`)
    expect(manifest.dependencies['@varde/vue']).toBe(`file:vendor/${snapshot.tarballs.vue}`)
    expect(await exists(join(baseline.dir, 'node_modules/@varde/vue/README.md'))).toBe(true)
    expect(await exists(join(baseline.dir, 'node_modules/@varde/tokens/dist/tokens.css'))).toBe(true)
    // Installed as a copy of what was packed, not as a link into the repository.
    expect((await readFile(join(baseline.dir, 'pnpm-lock.yaml'), 'utf8')).includes('link:')).toBe(false)
  })

  test.each(['typecheck', 'lint', 'build'])('`pnpm %s` exits 0', async (name) => {
    const { code, output } = await script(baseline, name)
    expect(code, output).toBe(0)
  })

  test('has no `varde:check` script to run', async () => {
    expect((await script(baseline, 'varde:check')).code).not.toBe(0)
  })

  test('`pnpm lint` loads no `eslint.config.js` from the directory of a file it lints: one put beside a component by hand is never run', async () => {
    // ESLint looks its configuration up from the directory of each file it lints, unless it is
    // told which one to use. A configuration is code, so one an agent could write beside its
    // components would be run by `pnpm lint`. The file is put here by hand: no rule lets an agent write it.
    const components = join(baseline.dir, 'components', TASK)
    const marker = join(root, 'the-planted-configuration-ran')
    await mkdir(components, { recursive: true })
    try {
      await writeFile(join(components, 'eslint.config.js'), `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(marker)}, 'ran')\nexport default []\n`)
      await writeFile(join(components, 'EksempelDel.vue'), '<template>\n  <p>Del</p>\n</template>\n')
      await script(baseline, 'lint')
      expect(await exists(marker), 'the configuration beside the component was loaded').toBe(false)
    } finally {
      await rm(join(baseline.dir, 'components'), { recursive: true, force: true })
      await rm(marker, { force: true })
    }
  })
})

describe('an agent-layer workspace', () => {
  test('has the instructions, the skill, the MCP server, the check script and the agent package', async () => {
    for (const path of ['AGENTS.md', '.claude/skills/build-varde-screen/SKILL.md', '.mcp.json', 'node_modules/@varde/agent/dist/cli.js']) expect(await exists(join(agentLayer.dir, path)), path).toBe(true)
    const manifest = await manifestOf(agentLayer)
    expect(manifest.scripts['varde:check']).toBe('varde check')
    expect(manifest.devDependencies['@varde/agent']).toBe(`file:vendor/${snapshot.tarballs.agent}`)
    const mcp = JSON.parse(await readFile(join(agentLayer.dir, '.mcp.json'), 'utf8')) as { mcpServers: Record<string, { command: string; args: string[] }> }
    expect(mcp.mcpServers).toEqual({ varde: { command: 'node', args: ['node_modules/@varde/agent/dist/cli.js', 'mcp'] } })
  })

  test.each(['typecheck', 'lint', 'build', 'varde:check'])('`pnpm %s` exits 0', async (name) => {
    const { code, output } = await script(agentLayer, name)
    expect(code, output).toBe(0)
  })

  // The check finds the application's own components and tokens, not a second copy of them.
  test('has one copy of the components and one of the tokens', async () => {
    const copies = (await readdir(join(agentLayer.dir, 'node_modules/.pnpm'))).filter((name) => name.startsWith('@varde+'))
    expect(copies.map((name) => name.split('@file')[0]).sort()).toEqual(['@varde+agent', '@varde+tokens', '@varde+vue'])
  })
})

describe('the two arms', () => {
  test('differ in `AGENTS.md`, `.claude/`, `.mcp.json`, the agent package with its tarball, and the one script, and in nothing else', async () => {
    const compared = (path: string) => !built(path) && path !== 'pnpm-lock.yaml'
    const inBaseline = new Map([...(await filesOf(baseline.dir))].filter(([path]) => compared(path)))
    const inAgentLayer = new Map([...(await filesOf(agentLayer.dir))].filter(([path]) => compared(path)))

    const onlyInAgentLayer = [...inAgentLayer.keys()].filter((path) => !inBaseline.has(path)).sort()
    expect(onlyInAgentLayer).toEqual(['.claude/skills/build-varde-screen/SKILL.md', '.mcp.json', 'AGENTS.md', `vendor/${snapshot.tarballs.agent}`])
    expect([...inBaseline.keys()].filter((path) => !inAgentLayer.has(path))).toEqual([])
    expect([...inBaseline.keys()].filter((path) => inBaseline.get(path) !== inAgentLayer.get(path))).toEqual(['package.json'])

    const before = await manifestOf(baseline)
    const after = await manifestOf(agentLayer)
    expect(after).toEqual({
      ...before,
      scripts: { ...before.scripts, 'varde:check': 'varde check' },
      devDependencies: { ...before.devDependencies, '@varde/agent': `file:vendor/${snapshot.tarballs.agent}` },
    })
  })

  test('have the same version of everything they both have', async () => {
    const packagesOf = async (workspace: Workspace) => new Set(await readdir(join(workspace.dir, 'node_modules/.pnpm')))
    const [inBaseline, inAgentLayer] = [await packagesOf(baseline), await packagesOf(agentLayer)]
    expect([...inBaseline].filter((name) => !inAgentLayer.has(name))).toEqual([])
    // ESLint is the starter's own in both, so `lint` is the same command with the same result.
    const eslint = (workspace: Workspace) => readFile(join(workspace.dir, 'node_modules/eslint/package.json'), 'utf8')
    expect(await eslint(agentLayer)).toBe(await eslint(baseline))
  })
})

describe('any workspace', () => {
  test('has the data of its task, and no `CLAUDE.md`', async () => {
    for (const workspace of [baseline, agentLayer, scoring]) {
      expect(await readFile(join(workspace.dir, 'data', `${TASK}.ts`), 'utf8')).toBe(await readFile(join(TASKS, TASK, 'data.ts'), 'utf8'))
      expect([...(await filesOf(workspace.dir)).keys()].filter((path) => /claude\.(?:local\.)?md$/i.test(path))).toEqual([])
    }
  })

  test('has the files of the starter as they are in the repository, but for the manifest', async () => {
    const files = await filesOf(baseline.dir)
    for (const [path, text] of await filesOf(STARTER)) if (path !== 'package.json') expect(files.get(path), path).toBe(text)
  })

  test('has no file that holds the path of the repository, in `node_modules` or outside it', async () => {
    for (const workspace of [baseline, agentLayer, scoring]) {
      // `grep` exits with 1 when it finds nothing, which is what is wanted.
      const found = await new Promise<string>((resolve, reject) => {
        execFile('grep', ['-rlF', '--', REPOSITORY, workspace.dir], { maxBuffer: 64 * 1024 * 1024 }, (error, stdout) => {
          if (error && error.code !== 1) reject(error)
          else resolve(stdout)
        })
      })
      expect(found).toBe('')
      // Nothing in it leads back to the repository either.
      for (const name of ['tokens', 'vue']) expect((await lstat(join(workspace.dir, 'node_modules/@varde', name))).isSymbolicLink()).toBe(true)
      // And as it was made, nothing in it says where it is, so it is the same wherever it is made.
      for (const [path, text] of await filesOf(workspace.dir)) if (!built(path)) expect(text.includes(root), path).toBe(false)
    }
  })

  test('has the same hash as another made from the same options, wherever it is', async () => {
    const again = await createWorkspace({ dir: join(root, 'elsewhere', 'baseline-again'), snapshot, arm: 'baseline', task: TASK })
    expect(again.hash).toBe(baseline.hash)
    expect(again.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(await readFile(join(again.dir, 'pnpm-lock.yaml'), 'utf8')).toBe(await readFile(join(baseline.dir, 'pnpm-lock.yaml'), 'utf8'))
  })

  // The versions are resolved when the snapshot is made, once for each set of packages, so a
  // workspace made later, for scoring, installs what the agent had.
  test('installs from the lockfile the snapshot has for its packages', async () => {
    expect((await readdir(join(snapshot.dir, 'locks'))).sort()).toEqual(['tokens+vue+agent.yaml', 'tokens+vue.yaml'])
    const lockfile = (name: string) => readFile(join(snapshot.dir, 'locks', name), 'utf8')
    expect(await readFile(join(baseline.dir, 'pnpm-lock.yaml'), 'utf8')).toBe(await lockfile('tokens+vue.yaml'))
    for (const workspace of [agentLayer, scoring]) expect(await readFile(join(workspace.dir, 'pnpm-lock.yaml'), 'utf8')).toBe(await lockfile('tokens+vue+agent.yaml'))
  })

  test('leaves the snapshot as it was made', async () => {
    expect(await readSnapshot(snapshot.dir)).toEqual(snapshot)
  })

  test('has another hash than one made from other options', () => {
    expect(new Set([baseline.hash, agentLayer.hash, scoring.hash]).size).toBe(3)
  })

  test('is made in a directory that does not exist, and an existing one is left as it is', async () => {
    const taken = join(root, 'taken')
    await mkdir(taken)
    await expect(createWorkspace({ dir: taken, snapshot, arm: 'baseline', task: TASK })).rejects.toThrow(/exists/)
    expect(await readdir(taken)).toEqual([])
  })

  test('is not made for a task whose name is not a name, and nothing is left behind', async () => {
    const dir = join(root, 'bad-task')
    await expect(createWorkspace({ dir, snapshot, arm: 'baseline', task: '../eksempel' })).rejects.toThrow(/task/)
    expect(await exists(dir)).toBe(false)
  })

  test('has no data when its task has none', async () => {
    const workspace = await createWorkspace({ dir: join(root, 'no-data'), snapshot, arm: 'baseline', task: 'uten-data' })
    expect(await exists(join(workspace.dir, 'data'))).toBe(false)
    expect(workspace.hash).not.toBe(baseline.hash)
  })
})

describe('a workspace an agent is started in', () => {
  /** What every solution of the task of these tests says, and nothing else does. */
  const SOLUTION = 'Løsningen på oppgaven'
  const SOLUTIONS = ['reference/pages/eksempel.vue', 'variants/raw/pages/eksempel.vue', 'variants/raw/components/eksempel/EksempelNavn.vue']

  test('holds no solution of its task: no page for it, and nothing of its reference or of a screen kept beside it', async () => {
    // The task has a reference and a variant, so that a workspace has neither says something.
    for (const solution of SOLUTIONS) expect(await readFile(join(TASKS, TASK, solution), 'utf8'), solution).toContain(SOLUTION)
    expect((await readdir(snapshot.dir, { recursive: true })).filter((file) => /reference|variants/.test(file))).toEqual([])

    for (const workspace of [baseline, agentLayer]) {
      const files = [...(await filesOf(workspace.dir))].filter(([path]) => !built(path))
      expect(files.map(([path]) => path).filter((path) => /(?:^|\/)(?:reference|variants)\//.test(path) || path === `pages/${TASK}.vue` || path.startsWith('components/'))).toEqual([])
      expect(files.filter(([, text]) => text.includes(Buffer.from(SOLUTION).toString('latin1'))).map(([path]) => path)).toEqual([])
    }
  })
})

describe('a scoring workspace', () => {
  test('has the agent package installed and nothing that `varde init` writes', async () => {
    expect(await exists(join(scoring.dir, 'node_modules/@varde/agent/dist/index.js'))).toBe(true)
    for (const path of ['AGENTS.md', '.claude', '.mcp.json']) expect(await exists(join(scoring.dir, path)), path).toBe(false)
    expect(Object.keys((await manifestOf(scoring)).scripts)).toEqual(['typecheck', 'lint', 'build'])
  })

  test('has the pages and the components of the files it was given, beside the starter’s own page', async () => {
    for (const path of ['pages/eksempel.vue', 'components/eksempel/EksempelPris.vue']) expect(await readFile(join(scoring.dir, path), 'utf8'), path).toBe(await readFile(join(FILES, path), 'utf8'))
    expect(await exists(join(scoring.dir, 'pages/index.vue'))).toBe(true)
    // Only `pages/` and `components/` are taken from them: they hold a configuration too.
    expect(await exists(join(FILES, 'nuxt.config.ts'))).toBe(true)
    expect(await readFile(join(scoring.dir, 'nuxt.config.ts'), 'utf8')).toBe(await readFile(join(STARTER, 'nuxt.config.ts'), 'utf8'))
  })

  test.each(['typecheck', 'lint', 'build'])('`pnpm %s` exits 0 with a page that reads the data and uses a component of its own', async (name) => {
    const { code, output } = await script(scoring, name)
    expect(code, output).toBe(0)
  })
})

describe('a workspace is made from its snapshot, not from the repository as it is now', () => {
  test('the starter and the data are the ones the snapshot was made with', async () => {
    // A starter and a task that the repository does not have: what it had when another round ran.
    const then = join(root, 'then')
    await cp(STARTER, join(then, 'starter'), { recursive: true, filter: (source) => !/node_modules|\.nuxt|\.output/.test(source) })
    await writeFile(join(then, 'starter/README.md'), '# Min side, som den var\n')
    await mkdir(join(then, 'tasks/eksempel'), { recursive: true })
    await writeFile(join(then, 'tasks/eksempel/data.ts'), `export const abonnement = { navn: 'Fri 5 GB', prisPerMaaned: 199 }\n`)
    const earlier = await createSnapshot(join(then, 'snapshot'), { starterDir: join(then, 'starter'), tasksDir: join(then, 'tasks') })
    expect(earlier.hash).not.toBe(snapshot.hash)

    // The directories it was made from are gone, and the repository has its own starter and tasks.
    await rm(join(then, 'starter'), { recursive: true })
    await rm(join(then, 'tasks'), { recursive: true })
    const workspace = await createWorkspace({ dir: join(then, 'workspace'), snapshot: await readSnapshot(earlier.dir), arm: 'baseline', task: TASK })
    expect(await readFile(join(workspace.dir, 'README.md'), 'utf8')).toBe('# Min side, som den var\n')
    expect(await readFile(join(workspace.dir, 'data/eksempel.ts'), 'utf8')).toContain('Fri 5 GB')
    expect(workspace.hash).not.toBe(baseline.hash)
  })

  test('a snapshot without the lockfile for its packages is an error, and no versions are resolved in its place', async () => {
    const lacking = join(root, 'lacking')
    await cp(snapshot.dir, lacking, { recursive: true })
    await rm(join(lacking, 'locks/tokens+vue.yaml'))
    const dir = join(root, 'from-lacking')
    await expect(createWorkspace({ dir, snapshot: { ...snapshot, dir: lacking }, arm: 'baseline', task: TASK })).rejects.toThrow(/has no lockfile for @varde\/tokens, @varde\/vue: locks\/tokens\+vue\.yaml could not be read/)
    expect(await exists(dir)).toBe(false)
    expect(await readdir(join(lacking, 'locks'))).toEqual(['tokens+vue+agent.yaml'])
  })

  test('two workspaces made at the same time from one snapshot are the same, and the snapshot is untouched', async () => {
    const [one, other] = await Promise.all(['one', 'other'].map((name) => createWorkspace({ dir: join(root, 'at-once', name), snapshot, arm: 'agent-layer', task: TASK })))
    expect(one!.hash).toBe(agentLayer.hash)
    expect(other!.hash).toBe(agentLayer.hash)
    expect(await readSnapshot(snapshot.dir)).toEqual(snapshot)
  })
})

// Nuxt names a plugin of Vue Router in the configuration it writes for the type checker, and the
// type checker looks for it from the workspace. The starter declares Vue Router so that it is found.
describe('the type check says nothing that is not about the application', () => {
  const PLUGIN_NOT_FOUND = 'Resolve plugin path failed'

  test('`pnpm typecheck` finds the plugins the configuration names', async () => {
    for (const workspace of [baseline, agentLayer]) {
      const { code, output } = await script(workspace, 'typecheck')
      expect(code, output).toBe(0)
      expect(output).not.toContain(PLUGIN_NOT_FOUND)
      expect(output).not.toMatch(/MODULE_NOT_FOUND|Cannot find module/)
    }
  })

  // What `nuxt typecheck` runs, without the paths the command of a package manager adds for it.
  test('so does the type checker run by itself', async () => {
    const { code, output } = await new Promise<{ code: number; output: string }>((resolve) => {
      execFile(process.execPath, ['node_modules/vue-tsc/bin/vue-tsc.js', '-b', '--noEmit', '--force'], { cwd: baseline.dir, env: workspaceEnv(), maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
        resolve({ code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, output: `${stdout}${stderr}` })
      })
    })
    expect(code, output).toBe(0)
    expect(output).not.toContain(PLUGIN_NOT_FOUND)
  })

  test('the router is the one Nuxt has, and there is one of it', async () => {
    for (const workspace of [baseline, agentLayer]) expect((await readdir(join(workspace.dir, 'node_modules/.pnpm'))).filter((name) => name.startsWith('vue-router@'))).toHaveLength(1)
    expect((await manifestOf(baseline)).dependencies['vue-router']).toMatch(/^\d+\.\d+\.\d+$/)
  })
})

describe('the command, without a snapshot', () => {
  const evals = (...args: string[]) => promisify(execFile)(process.execPath, ['src/cli.ts', ...args], { cwd: EVALS, env: workspaceEnv(), maxBuffer: 64 * 1024 * 1024 })

  // Each packs a snapshot of its own and keeps it by what it holds, so neither takes away what the other is reading.
  test('`workspace` run twice at the same time makes two workspaces that are the same', async () => {
    const dirs = [join(root, 'cli-one'), join(root, 'cli-other')]
    const made = await Promise.all(dirs.map((dir) => evals('workspace', '--arm', 'baseline', '--task', 'smoke', '--out', dir)))
    const [one, other] = made.map(({ stdout }) => JSON.parse(stdout) as Workspace)
    expect(one!.hash).toBe(other!.hash)
    for (const dir of dirs) expect(await exists(join(dir, 'node_modules/@varde/vue/README.md'))).toBe(true)
  })
})
