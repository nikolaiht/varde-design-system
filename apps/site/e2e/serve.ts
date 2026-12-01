import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// Serves the generated site, `.output/public`, the way a static host does: a file at its path, a
// directory by its `index.html`, and `404.html` with the status 404 for anything else. It is for
// the end-to-end tests and for `make demo`, and binds to this machine only.
//
// The files under `/runs/` are the screens the eval runs built, which a page shows in a sandboxed
// frame. Such a frame has an origin of its own, so the scripts and the styles of the screen are
// asked for from another origin than the one that serves them, and a browser loads them only
// when the answer says any origin may: `Access-Control-Allow-Origin: *`. A host the site is
// published on has to answer the same for `/runs/`, or the frames stay empty.

const ROOT = fileURLToPath(new URL('../.output/public', import.meta.url))
const PORT = Number(process.env.PORT ?? 5185)

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

/** The file a request path names, or `undefined` when there is none or the path leaves the site. */
async function fileFor(pathname: string): Promise<string | undefined> {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return undefined
  }
  const path = normalize(join(ROOT, decoded))
  if (path !== ROOT && !path.startsWith(ROOT + sep)) return undefined
  if (await isFile(path)) return path
  const index = join(path, 'index.html')
  return (await isFile(index)) ? index : undefined
}

const server = createServer((request, response) => {
  void (async () => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost')
    const found = await fileFor(pathname)
    const file = found ?? join(ROOT, '404.html')
    try {
      const body = await readFile(file)
      response.writeHead(found === undefined ? 404 : 200, {
        'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
        ...(pathname.startsWith('/runs/') ? { 'access-control-allow-origin': '*' } : {}),
      })
      response.end(body)
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
      response.end('Not found')
    }
  })()
})

server.listen(PORT, 'localhost', () => console.log(`Serving ${ROOT} at http://localhost:${PORT}`))
