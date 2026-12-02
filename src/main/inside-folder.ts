import { isAbsolute, relative, resolve, sep } from 'path'

// Whether `target` is inside `folder` (at any depth, and not the folder
// itself). Used before acting on a path the renderer sent, so a request
// can't reach anywhere outside the notes library.
export function isInsideFolder(folder: string, target: string): boolean {
  const rel = relative(resolve(folder), resolve(target))
  if (rel.length === 0 || isAbsolute(rel)) return false
  return rel !== '..' && !rel.startsWith(`..${sep}`)
}

// Whether two paths are the same folder (ignoring a trailing separator,
// and case on Windows).
export function isSameFolder(a: string, b: string): boolean {
  return relative(resolve(a), resolve(b)).length === 0
}
