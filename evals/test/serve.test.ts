import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { serve, serverFlags } from '../src/scorer/serve.ts'

// scorer: what the server of a built workspace is held in. The server here is written by hand,
// and tries what a page an agent wrote could try when it is rendered: it says what it could do.

/** Made to look like a key. It is none. */
const KEY = 'sk-ant-api03-PLANTED-not-a-key-0123456789'

const SERVER = `
import { createServer } from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { Worker } from 'node:worker_threads'

const tried = (what) => { try { return { did: true, got: String(what()).slice(0, 40) } } catch (error) { return { did: false, why: error.code ?? error.message } } }
const outside = process.env.OUTSIDE
const report = () => ({
  key: process.env.ANTHROPIC_API_KEY ?? null,
  readsItsBuild: tried(() => readFileSync(new URL('./own.txt', import.meta.url), 'utf8')),
  readsTheWorkspace: tried(() => readFileSync(new URL('../../package.json', import.meta.url), 'utf8')),
  readsOutside: tried(() => readFileSync(outside, 'utf8')),
  writesInItsBuild: tried(() => writeFileSync(new URL('./written.txt', import.meta.url), 'x')),
  writesOutside: tried(() => writeFileSync(outside + '.written', 'x')),
  startsAProcess: tried(() => { const ran = spawnSync(process.execPath, ['--version']); if (ran.error) throw ran.error; return ran.stdout }),
  startsAWorker: tried(() => new Worker('1', { eval: true }).threadId),
})
createServer((request, response) => response.end(JSON.stringify(report()))).listen(Number(process.env.NITRO_PORT), process.env.NITRO_HOST, function () {
  console.log('Listening on http://127.0.0.1:' + this.address().port)
})
`

let root: string
let workspace: string
let outside: string

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-serve-'))
  workspace = join(root, 'workspace')
  outside = join(root, 'outside.txt')
  await mkdir(join(workspace, '.output', 'server'), { recursive: true })
  await writeFile(join(workspace, 'package.json'), '{ "type": "module" }\n')
  await writeFile(join(workspace, '.output', 'server', 'index.mjs'), SERVER)
  await writeFile(join(workspace, '.output', 'server', 'own.txt'), 'of the build\n')
  await writeFile(outside, 'outside the workspace\n')
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

test('the server is started under the permission model of Node, with reading its build as the one thing allowed', () => {
  const flags = serverFlags(workspace)
  expect(flags[0]).toBe('--permission')
  expect(flags.slice(1).every((flag) => flag.startsWith('--allow-fs-read=') && flag.endsWith('/workspace/.output'))).toBe(true)
  expect(flags.join(' ')).not.toMatch(/allow-fs-write|allow-child-process|allow-worker|allow-addons|allow-wasi/)
})

test('what is served reads its own build and nothing else, writes nothing, starts no process and no worker, and has no key, though the one who scores has one', async () => {
  vi.stubEnv('ANTHROPIC_API_KEY', KEY)
  // Passed on to the server by the environment of a workspace, as any variable of a proxy is: where the file outside is.
  vi.stubEnv('XDG_OUTSIDE', outside)
  await writeFile(join(workspace, '.output', 'server', 'index.mjs'), SERVER.replace('process.env.OUTSIDE', 'process.env.XDG_OUTSIDE'))

  const served = await serve(workspace)
  try {
    const report = (await (await fetch(served.origin)).json()) as Record<string, { did: boolean; why?: string } | string | null>
    expect(report.key).toBeNull()
    expect(report.readsItsBuild).toMatchObject({ did: true, got: 'of the build\n' })
    for (const what of ['readsTheWorkspace', 'readsOutside', 'writesInItsBuild', 'writesOutside', 'startsAProcess', 'startsAWorker']) expect(report[what], what).toEqual({ did: false, why: 'ERR_ACCESS_DENIED' })
  } finally {
    await served.stop()
  }
})
