import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { expect, test } from 'vitest'

// What is in the package as it is published: `pnpm pack`, asked what it would put in the tarball
// without writing one. The package is built before these tests run.

const PACKAGE = fileURLToPath(new URL('..', import.meta.url))

async function packedFiles(): Promise<string[]> {
  const { stdout } = await promisify(execFile)('pnpm', ['pack', '--dry-run', '--json'], { cwd: PACKAGE })
  const packed = JSON.parse(stdout) as { files: { path: string }[] }
  return packed.files.map((file) => file.path)
}

test('the package holds the command, the registry with its schema and the README, and neither source nor tests', async () => {
  const files = await packedFiles()
  expect(files).toEqual(expect.arrayContaining(['package.json', 'README.md', 'dist/cli.js', 'dist/index.js', 'dist/eslint.js', 'dist/registry.json', 'dist/registry.schema.json']))
  // What `varde init` and `varde mcp` load when they are asked for.
  expect(files).toEqual(expect.arrayContaining(['dist/init/init.js', 'dist/init/templates.js', 'dist/mcp/server.js']))
  for (const file of files) expect(file).not.toMatch(/^(?:src|test|scripts)\//)
})

test('the command in the package starts with the line that runs it with Node', async () => {
  const cli = await readFile(new URL('../dist/cli.js', import.meta.url), 'utf8')
  expect(cli.startsWith('#!/usr/bin/env node\n')).toBe(true)
})

// A dependency on a package of the workspace is packed as a version range, and installing the
// tarball then asks the registry for it. The packages of Varde are peers: what the application has.
test('the packed manifest has no package of Varde among its dependencies, and has the components and the tokens as peers', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'varde-agent-pack-'))
  try {
    const { stdout } = await promisify(execFile)('pnpm', ['pack', '--pack-destination', directory, '--json'], { cwd: PACKAGE })
    const { filename } = JSON.parse(stdout) as { filename: string }
    const packed = await promisify(execFile)('tar', ['-xzOf', filename, 'package/package.json'])
    const manifest = JSON.parse(packed.stdout) as { dependencies: Record<string, string>; peerDependencies: Record<string, string> }
    expect(Object.keys(manifest.dependencies).length).toBeGreaterThan(0)
    expect(Object.keys(manifest.dependencies).filter((name) => name.startsWith('@varde/'))).toEqual([])
    expect(Object.keys(manifest.peerDependencies).sort()).toEqual(['@varde/tokens', '@varde/vue', 'typescript'])
    // Nothing of the workspace is left in what is published.
    expect(packed.stdout).not.toContain('workspace:')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
