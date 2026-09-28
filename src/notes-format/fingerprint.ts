// FNV-1a instead of Node's crypto module, so this works unchanged in a
// sandboxed renderer, the main process, and plain Node test runs.
export function computeFingerprint(text: string): string {
  const normalized = text.trim().replace(/\s+/g, ' ')
  let hash = 0x811c9dc5
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}
