// The renderer has no Node `path` module. The app is Windows-only for now
// (see docs/spec.md), so a plain backslash join is enough.
export function joinPath(dir: string, relative: string): string {
  const normalizedDir = dir.replace(/[\\/]+$/, '')
  const normalizedRelative = relative.replace(/\//g, '\\')
  return `${normalizedDir}\\${normalizedRelative}`
}

export function withoutExtension(fileName: string): string {
  const dotIndex = fileName.lastIndexOf('.')
  return dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName
}

export function baseName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() ?? filePath
}
