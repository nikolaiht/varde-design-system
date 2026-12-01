import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { typecheckResult } from '../src/scorer/checks/typecheck.ts'
import { serve } from '../src/scorer/serve.ts'

// The parts of the scorer that read what a command said, on what a command could say. What the
// commands do say, in a workspace, is in `scorer.test.ts`.

let root: string

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-checks-'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

const said = (code: number, ...lines: string[]) => ({ code, stdout: lines.join('\n'), stderr: '' })

test('a type check that ends well and says nothing is a pass with nothing found', () => {
  expect(typecheckResult('smoke', said(0))).toEqual({ status: 'pass', findings: [] })
})

test('a diagnostic in the page or in a component of the run fails the type check, and is the finding', () => {
  const result = typecheckResult(
    'smoke',
    said(
      2,
      `pages/smoke.vue(13,41): error TS2345: Argument of type 'string' is not assignable to parameter of type 'boolean'.`,
      `  Type 'string' is not assignable to type 'boolean'.`,
      `components/smoke/Bryter.vue(3,7): error TS2322: Type 'number' is not assignable to type 'string'.`,
      `pages/index.vue(1,1): error TS1005: ';' expected.`,
    ),
  )
  expect(result).toEqual({
    status: 'fail',
    findings: [
      { where: 'pages/smoke.vue:13:41', what: `TS2345: Argument of type 'string' is not assignable to parameter of type 'boolean'.` },
      { where: 'components/smoke/Bryter.vue:3:7', what: `TS2322: Type 'number' is not assignable to type 'string'.` },
    ],
  })
})

test('diagnostics that are all outside the files of the run leave the check passed, and one finding says that they are there', () => {
  const result = typecheckResult(
    'smoke',
    said(2, `pages/index.vue(1,1): error TS1005: ';' expected.`, `data/smoke.ts(4,3): error TS2322: Type 'number' is not assignable to type 'string'.`, `data/smoke.ts(9,3): error TS2322: Type 'number' is not assignable to type 'string'.`),
  )
  expect(result).toEqual({
    status: 'pass',
    findings: [{ where: 'nuxt typecheck', what: 'The type check ended with an error: 3 diagnostics in 2 files, none of them a file of the run.' }],
  })
})

test('a type check that ends badly and names no place fails: the files of the run were not checked', () => {
  expect(typecheckResult('smoke', said(1, 'Error: Cannot find module vue-tsc'))).toEqual({
    status: 'fail',
    findings: [{ where: 'nuxt typecheck', what: 'The type check ended with an error and reported no diagnostic.' }],
  })
})

/** A built application as far as `serve` knows it: a server that says where it listens, in the pieces given, a moment apart. */
async function fakeBuild(name: string, pieces: (port: number) => string[]): Promise<string> {
  const dir = join(root, name)
  await mkdir(join(dir, '.output/server'), { recursive: true })
  await writeFile(
    join(dir, '.output/server/index.mjs'),
    `import { createServer } from 'node:http'
const pieces = ${pieces.toString()}
const server = createServer((request, response) => response.end('her'))
server.listen(Number(process.env.NITRO_PORT), process.env.NITRO_HOST, async () => {
  for (const piece of pieces(server.address().port)) {
    process.stdout.write(piece)
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
})
`,
  )
  return dir
}

test('the address a server listens on is read as a whole line, also when it is written in pieces', async () => {
  const dir = await fakeBuild('in-pieces', (port) => ['Starter\nListening on http://127.0.0', `.1:${String(port).slice(0, 2)}`, `${String(port).slice(2)}\n`])
  const server = await serve(dir)
  try {
    expect(server.origin).toMatch(/^http:\/\/127\.0\.0\.1:\d{4,5}$/)
    expect(await (await fetch(server.origin)).text()).toBe('her')
  } finally {
    await server.stop()
  }
})

test('a server that ends before it listens is an error that holds what it said', async () => {
  const dir = join(root, 'ends')
  await mkdir(join(dir, '.output/server'), { recursive: true })
  await writeFile(join(dir, '.output/server/index.mjs'), `console.error('Mangler konfigurasjon'); process.exit(3)\n`)
  await expect(serve(dir)).rejects.toThrow(/ended with the exit code 3 before it listened:\nMangler konfigurasjon/)
})
