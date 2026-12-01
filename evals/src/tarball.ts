import { createHash } from 'node:crypto'
import { crc32, gunzipSync } from 'node:zlib'

// A tarball as what it holds: files, each with a path, a mode and its bytes. pnpm packs a package
// into a `.tgz` whose bytes say more than that: the gzip header names the operating system, and
// how the files are compressed depends on the build of zlib that did it. A hash of that file,
// and the integrity a lockfile records of it, would then differ between two machines that packed
// the same files. So a packed tarball is read, and written again here in one way only: the files
// in the order of their paths, nothing in a header but the path, the mode and the size, and
// stored without compression. The bytes of the tarball are then a function of its files alone.

/** One file of a tarball. */
export interface Member {
  /** Its path in the archive, with forward slashes: `package/dist/index.js`. */
  path: string
  /** Its permissions: 0o644, or 0o755 for a file that is run. */
  mode: number
  bytes: Buffer
}

const BLOCK = 512

const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** The text of a field of a header: up to its first NUL. */
function text(header: Buffer, start: number, length: number): string {
  const field = header.subarray(start, start + length)
  const end = field.indexOf(0)
  return field.subarray(0, end === -1 ? length : end).toString('utf8')
}

/** The records of an extended header: `<length> <key>=<value>\n`, one after the other. */
function extended(bytes: Buffer): Record<string, string> {
  const records: Record<string, string> = {}
  for (let at = 0; at < bytes.length; ) {
    const space = bytes.indexOf(0x20, at)
    const length = Number(bytes.subarray(at, space).toString('utf8'))
    if (space === -1 || !Number.isInteger(length) || length <= 0) throw new Error('The tarball has an extended header that cannot be read.')
    const [key = '', ...value] = bytes.subarray(space + 1, at + length - 1).toString('utf8').split('=')
    records[key] = value.join('=')
    at += length
  }
  return records
}

/** The files a gzipped tarball holds, in the order of their paths. It is an error when it holds anything but files and directories. */
export function readTarball(tgz: Buffer): Member[] {
  const tar = gunzipSync(tgz)
  const members: Member[] = []
  let longPath: string | undefined
  for (let at = 0; at + BLOCK <= tar.length; ) {
    const header = tar.subarray(at, at + BLOCK)
    // The archive ends in blocks of zeros.
    if (header.every((byte) => byte === 0)) break
    const size = Number.parseInt(text(header, 124, 12).trim() || '0', 8)
    const type = String.fromCharCode(header[156] ?? 0)
    const body = tar.subarray(at + BLOCK, at + BLOCK + size)
    at += BLOCK + Math.ceil(size / BLOCK) * BLOCK

    if (type === 'x') {
      // An extended header of the file after it: where its path is, when it is too long for the header.
      longPath = extended(body).path
      continue
    }
    if (type === 'L') {
      longPath = body.subarray(0, body.indexOf(0) === -1 ? body.length : body.indexOf(0)).toString('utf8')
      continue
    }
    const prefix = text(header, 345, 155)
    const path = longPath ?? (prefix === '' ? text(header, 0, 100) : `${prefix}/${text(header, 0, 100)}`)
    longPath = undefined
    if (type === '5') continue
    if (type !== '0' && type !== '\0') throw new Error(`The tarball holds "${path}", which is no file: an entry of type "${type}".`)
    members.push({ path, mode: Number.parseInt(text(header, 100, 8).trim() || '0', 8) & 0o777, bytes: Buffer.from(body) })
  }
  return members.sort((a, b) => inOrder(a.path, b.path))
}

/** Where a path is cut in two for a header: the part before a slash, of at most 155 bytes, and the rest, of at most 100. */
function cut(path: string): { name: string; prefix: string } {
  if (Buffer.byteLength(path) <= 100) return { name: path, prefix: '' }
  for (let slash = path.indexOf('/'); slash !== -1; slash = path.indexOf('/', slash + 1)) {
    const [prefix, name] = [path.slice(0, slash), path.slice(slash + 1)]
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(name) <= 100 && name !== '') return { name, prefix }
  }
  throw new Error(`The path "${path}" is too long to be written to a tarball.`)
}

/** A number as a field of a header: in octal, with zeros before it and a NUL after it. */
const octal = (value: number, length: number): string => `${value.toString(8).padStart(length - 1, '0')}\0`

function headerOf(member: Member): Buffer {
  const header = Buffer.alloc(BLOCK)
  const { name, prefix } = cut(member.path)
  header.write(name, 0, 100, 'utf8')
  header.write(octal(member.mode & 0o777, 8), 100, 8, 'ascii')
  // No owner, no group and no time: none of them is a part of what a package is.
  header.write(octal(0, 8), 108, 8, 'ascii')
  header.write(octal(0, 8), 116, 8, 'ascii')
  header.write(octal(member.bytes.length, 12), 124, 12, 'ascii')
  header.write(octal(0, 12), 136, 12, 'ascii')
  // The checksum is summed with spaces where it is to stand.
  header.write('        ', 148, 8, 'ascii')
  header.write('0', 156, 1, 'ascii')
  header.write('ustar\0', 257, 6, 'ascii')
  header.write('00', 263, 2, 'ascii')
  header.write(prefix, 345, 155, 'utf8')
  const sum = header.reduce((total, byte) => total + byte, 0)
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii')
  return header
}

/** The most bytes one block of a deflate stream holds when nothing is compressed. */
const STORED = 0xffff

/**
 * Bytes as a gzip file in which nothing is compressed: the header, with no time, no name and no
 * operating system, then the bytes in stored blocks, their checksum and their length. Written
 * here and not by zlib, so the same bytes go in and the same file comes out, wherever it is done.
 */
function gzipStored(bytes: Buffer): Buffer {
  const parts: Buffer[] = [Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff])]
  for (let at = 0; at === 0 || at < bytes.length; at += STORED) {
    const block = bytes.subarray(at, at + STORED)
    const start = Buffer.alloc(5)
    start[0] = at + STORED >= bytes.length ? 1 : 0
    start.writeUInt16LE(block.length, 1)
    start.writeUInt16LE(~block.length & 0xffff, 3)
    parts.push(start, block)
  }
  const end = Buffer.alloc(8)
  end.writeUInt32LE(crc32(bytes), 0)
  end.writeUInt32LE(bytes.length % 2 ** 32, 4)
  return Buffer.concat([...parts, end])
}

/**
 * A gzipped tarball of these files, and of nothing else that could differ: the files in the order
 * of their paths, each with its path, its mode and its bytes. The same files are the same bytes.
 */
export function writeTarball(members: readonly Member[]): Buffer {
  const blocks: Buffer[] = []
  for (const member of [...members].sort((a, b) => inOrder(a.path, b.path))) {
    blocks.push(headerOf(member), member.bytes, Buffer.alloc((BLOCK - (member.bytes.length % BLOCK)) % BLOCK))
  }
  // Two blocks of zeros end an archive.
  blocks.push(Buffer.alloc(2 * BLOCK))
  return gzipStored(Buffer.concat(blocks))
}

/** SHA-256, as hexadecimal, of what a tarball holds: the path, the mode and the bytes of each file, in the order of the paths. */
export function hashOfMembers(members: readonly Member[]): string {
  const hash = createHash('sha256')
  for (const member of [...members].sort((a, b) => inOrder(a.path, b.path))) hash.update(`${member.path}\0${member.mode.toString(8)}\0${createHash('sha256').update(member.bytes).digest('hex')}\0`)
  return hash.digest('hex')
}
