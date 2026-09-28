// The renderer has no Node `path` module. The app is Windows-only for now
// (see docs/spec.md), so a plain backslash join is enough.
export function joinPath(dir: string, relative: string): string {
  const normalizedDir = dir.replace(/[\\/]+$/, '')
  const normalizedRelative = relative.replace(/\//g, '\\')
  return `${normalizedDir}\\${normalizedRelative}`
}
