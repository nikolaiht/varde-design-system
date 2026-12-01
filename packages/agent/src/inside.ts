import { isAbsolute, relative, sep } from 'node:path'

/** Whether a path is the directory or is in it. Both are absolute, and neither is followed: a link is where it is, not where it leads. */
export function isInside(directory: string, path: string): boolean {
  const fromDirectory = relative(directory, path)
  return fromDirectory !== '..' && !fromDirectory.startsWith(`..${sep}`) && !isAbsolute(fromDirectory)
}
