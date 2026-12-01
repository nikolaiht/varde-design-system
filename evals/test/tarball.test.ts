import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { hashOfMembers, readTarball, writeTarball } from '../src/tarball.ts'
import type { Member } from '../src/tarball.ts'

// A tarball as what it holds. The ones written here are read by `tar` of the machine, which is
// what tells that they are tarballs anyone can read, and the ones `tar` writes are read here.

const run = promisify(execFile)

const MEMBERS: Member[] = [
  { path: 'package/package.json', mode: 0o644, bytes: Buffer.from('{ "name": "eksempel" }\n') },
  { path: 'package/dist/cli.js', mode: 0o755, bytes: Buffer.from('#!/usr/bin/env node\nconsole.log("æøå")\n') },
  { path: 'package/dist/tom.txt', mode: 0o644, bytes: Buffer.alloc(0) },
  // Longer than one block, and longer than one stored block of a deflate stream.
  { path: 'package/dist/stor.bin', mode: 0o644, bytes: Buffer.from(Array.from({ length: 150_001 }, (_, index) => index % 251)) },
  // A path too long for the name of a header, which is cut at a slash.
  { path: `package/dist/${'en-ganske-lang-mappe/'.repeat(5)}en-fil-med-et-langt-navn.d.ts`, mode: 0o644, bytes: Buffer.from('export {}\n') },
]

let root: string

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-tarball-'))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

test('a tarball that is written is read back as the files it was written from, in the order of their paths', () => {
  const read = readTarball(writeTarball(MEMBERS))
  expect(read.map((member) => member.path)).toEqual(MEMBERS.map((member) => member.path).sort())
  for (const member of MEMBERS) expect(read.find(({ path }) => path === member.path)).toEqual(member)
})

test('the same files are the same bytes, in whatever order they are given, and the bytes say nothing of when or where', () => {
  const written = writeTarball(MEMBERS)
  expect(writeTarball([...MEMBERS].reverse()).equals(written)).toBe(true)
  // The header of the gzip file: no time, no flags, and no operating system.
  expect([...written.subarray(0, 10)]).toEqual([0x1f, 0x8b, 0x08, 0, 0, 0, 0, 0, 0, 0xff])
})

test('`tar` of the machine unpacks a tarball that was written here: every file, with its bytes and its mode', async () => {
  const dir = join(root, 'unpacked')
  await mkdir(dir)
  await writeFile(join(root, 'written.tgz'), writeTarball(MEMBERS))
  await run('tar', ['-xzf', join(root, 'written.tgz'), '-C', dir])

  for (const member of MEMBERS) {
    expect((await readFile(join(dir, member.path))).equals(member.bytes), member.path).toBe(true)
    expect((await stat(join(dir, member.path))).mode & 0o777, member.path).toBe(member.mode)
  }
})

test('a tarball `tar` of the machine wrote is read here, and written again it is the same as one written from the files', async () => {
  const dir = join(root, 'unpacked')
  // `COPYFILE_DISABLE`: on macOS, `tar` otherwise adds a file of its own for the attributes of each file.
  await run('tar', ['-czf', join(root, 'packed.tgz'), '-C', dir, 'package'], { env: { ...process.env, COPYFILE_DISABLE: '1' } })
  const read = readTarball(await readFile(join(root, 'packed.tgz')))

  expect(read).toEqual([...MEMBERS].sort((a, b) => (a.path < b.path ? -1 : 1)))
  expect(writeTarball(read).equals(writeTarball(MEMBERS))).toBe(true)
})

test('the hash of what a tarball holds is of the path, the mode and the bytes of each file, and of nothing else', () => {
  const hash = hashOfMembers(MEMBERS)
  expect(hash).toMatch(/^[0-9a-f]{64}$/)
  expect(hashOfMembers([...MEMBERS].reverse())).toBe(hash)
  expect(hashOfMembers(readTarball(writeTarball(MEMBERS)))).toBe(hash)

  const [first, ...rest] = MEMBERS as [Member, ...Member[]]
  expect(hashOfMembers([{ ...first, path: 'package/annet.json' }, ...rest])).not.toBe(hash)
  expect(hashOfMembers([{ ...first, mode: 0o755 }, ...rest])).not.toBe(hash)
  expect(hashOfMembers([{ ...first, bytes: Buffer.from('{}') }, ...rest])).not.toBe(hash)
  expect(hashOfMembers(rest)).not.toBe(hash)
})

test('a tarball that holds something that is no file is an error', () => {
  // A header of a link, by hand: the type is the byte at 156.
  const tar = Buffer.alloc(3 * 512)
  tar.write('package/lenke', 0, 'utf8')
  tar.write('0000777\0', 100, 'ascii')
  tar.write('00000000000\0', 124, 'ascii')
  tar.write('2', 156, 'ascii')
  expect(() => readTarball(gzipSync(tar))).toThrow('which is no file')
})
