import { realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename } from 'node:path'

// What is stored of a run is read by anyone: it is committed, and shown on a site. So everything
// that says where the run was made, on whose machine and with which key is taken out of it first.

export interface Secrets {
  /** The directory the agent worked in. */
  workspace: string
  /** The home directory of the one who runs the round. Its last part is taken to be the name of the user. */
  home: string
  /** The API key. Empty when there is none to look for. */
  key: string
}

/** Anything that looks like a key of the API, whoever's it is. */
const KEY_LIKE = /sk-ant-[\w-]+/g

const escaped = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/** A path, where it is a path of its own and not the end of a longer one: `/tmp` is not found in `/private/tmp`. */
const asPath = (path: string): RegExp => new RegExp(String.raw`(?<![\w.-])${escaped(path)}(?![\w-])`, 'g')

/** A path as it is written and as the file system resolves it, which differ when a part of it is a link. The longer first. */
function bothWaysOf(path: string): string[] {
  let real = path
  try {
    real = realpathSync(path)
  } catch {
    // It is not there, so it is written in one way only.
  }
  return [...new Set([real, path])].filter((way) => way !== '' && way !== '/').sort((a, b) => b.length - a.length)
}

/**
 * A copy of a value with, in every string of it at any depth, the keys of objects among them:
 * the workspace replaced with `<workspace>`, the temporary directory with `<tmp>`, the home
 * directory with `<home>`, the key and anything that looks like a key with `<key>`, and the name
 * of the user, where it is a part of a path, with `<user>`.
 */
export function scrub(value: unknown, secrets: Secrets): unknown {
  const user = basename(secrets.home)
  // In this order: the workspace is in the temporary directory, and the name of the user is in the home directory.
  const replacements: [RegExp | string, string][] = [
    ...bothWaysOf(secrets.workspace).map((path): [RegExp, string] => [asPath(path), '<workspace>']),
    ...bothWaysOf(tmpdir()).map((path): [RegExp, string] => [asPath(path), '<tmp>']),
    ...bothWaysOf(secrets.home).map((path): [RegExp, string] => [asPath(path), '<home>']),
    ...(secrets.key === '' ? [] : [[secrets.key, '<key>'] as [string, string]]),
    [KEY_LIKE, '<key>'],
    ...(user === '' ? [] : [[new RegExp(String.raw`(?<=[/\\])${escaped(user)}(?![\w.-])`, 'g'), '<user>'] as [RegExp, string]]),
  ]
  const clean = (text: string): string => replacements.reduce((cleaned, [secret, name]) => cleaned.replaceAll(secret, name), text)

  const copy = (part: unknown): unknown => {
    if (typeof part === 'string') return clean(part)
    if (Array.isArray(part)) return part.map(copy)
    if (typeof part === 'object' && part !== null) return Object.fromEntries(Object.entries(part).map(([key, inner]) => [clean(key), copy(inner)]))
    return part
  }
  return copy(value)
}
