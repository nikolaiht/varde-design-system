import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { LATEST_PROTOCOL_VERSION } from '@modelcontextprotocol/sdk/types.js'
import type { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { loadRegistry } from '../src/registry/load.ts'

// The MCP server as an agent starts it: `varde mcp`, the compiled `dist/cli.js`, spoken to over
// its stdin and stdout. The package is built before these tests run.

const CLI = fileURLToPath(new URL('../dist/cli.js', import.meta.url))
const registry = loadRegistry()

let root: string
/** An application with nothing installed, and one with another version of the components. */
let plain: string
let mismatched: string

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-agent-mcp-stdio-'))
  plain = await mkdtemp(join(root, 'application-'))
  mismatched = await mkdtemp(join(root, 'application-'))
  await mkdir(join(mismatched, 'node_modules/@varde/vue'), { recursive: true })
  await writeFile(join(mismatched, 'node_modules/@varde/vue/package.json'), JSON.stringify({ name: '@varde/vue', version: '99.0.0' }))
  await writeFile(join(mismatched, 'app.vue'), '<template>\n  <button>Betal faktura</button>\n</template>\n')
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

/** Starts `varde mcp` in the directory with the SDK's client, and gives the client and what the server wrote to stderr. */
async function start(cwd: string): Promise<{ client: Client; stderr: () => string }> {
  const transport = new StdioClientTransport({ command: process.execPath, args: [CLI, 'mcp'], cwd, stderr: 'pipe' })
  let stderr = ''
  transport.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
  const client = new Client({ name: 'test', version: '0.0.0' })
  await client.connect(transport)
  return { client, stderr: () => stderr }
}

test('`varde mcp` is the server: it lists the tools and answers a call', async () => {
  const { client, stderr } = await start(plain)
  try {
    const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
    expect(client.getServerVersion()).toMatchObject({ name: 'varde', version: manifest.version })
    const { tools } = await client.listTools()
    expect(tools.map((tool) => tool.name)).toEqual(['list_components', 'get_component', 'search_tokens', 'check_code'])
    const listed = await client.callTool({ name: 'list_components' })
    expect(listed.isError).not.toBe(true)
    expect(listed.structuredContent).toEqual({ components: registry.components.map(({ name, purpose }) => ({ name, purpose })) })
  } finally {
    await client.close()
  }
  expect(stderr()).toBe('')
})

test('the working directory of `varde mcp` is the application, and a version mismatch is said once on stderr', async () => {
  const { client, stderr } = await start(mismatched)
  try {
    const listed = await client.callTool({ name: 'list_components' })
    const { warning } = listed.structuredContent as { warning: string }
    expect(warning).toContain('99.0.0 is installed')
    const checked = await client.callTool({ name: 'check_code', arguments: { path: 'app.vue' } })
    expect(checked.structuredContent).toMatchObject({ findings: [{ file: 'app.vue', rule: 'no-raw-element' }], warning })
    expect(stderr()).toBe(`Warning: ${warning}\n`)
  } finally {
    await client.close()
  }
})

/**
 * Starts `varde mcp`, writes the messages to its stdin one at a time, each when the one before it
 * has been answered, then closes stdin. Gives everything the process wrote, and how it ended.
 */
function converse(cwd: string, messages: JSONRPCMessage[]): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, 'mcp'], { cwd, stdio: 'pipe' })
    let stdout = ''
    let stderr = ''
    let answered = 0
    const next = () => {
      const message = messages.shift()
      if (message === undefined) return child.stdin.end()
      child.stdin.write(`${JSON.stringify(message)}\n`)
      // Nothing answers a notification.
      if (!('id' in message)) next()
    }
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
      const lines = stdout.split('\n').length - 1
      for (; answered < lines; answered++) next()
    })
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.on('error', reject)
    child.on('close', (code) => resolve({ stdout, stderr, code }))
    next()
  })
}

// Also with a warning to give and a file with findings to check, which are what there is to say
// beside the answers: nothing of it may be on stdout.
test('every line `varde mcp` writes to stdout is a protocol message, and it ends when its stdin does', async () => {
  const { stdout, stderr, code } = await converse(mismatched, [
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: LATEST_PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: 'test', version: '0.0.0' } },
    },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_components', arguments: {} } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'check_code', arguments: { path: 'app.vue' } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_component', arguments: { name: 'VdButon' } } },
  ])
  expect(code).toBe(0)
  expect(stdout.endsWith('\n')).toBe(true)
  const lines = stdout.trimEnd().split('\n')
  const messages = lines.map((line) => JSON.parse(line) as { jsonrpc: string; id: number; result?: Record<string, unknown> })
  expect(messages.map((message) => message.id)).toEqual([1, 2, 3, 4, 5])
  for (const message of messages) expect(message).toMatchObject({ jsonrpc: '2.0', result: {} })
  expect(messages[3]?.result).toMatchObject({ structuredContent: { filesChecked: 1 } })
  expect(messages[4]?.result).toMatchObject({ isError: true })
  expect(stderr).toMatch(/^Warning: This registry describes @varde\/vue .* 99\.0\.0 is installed, .*\.\n$/)
})
