// Links the app may hand to the operating system to open (in the default
// browser or mail app). Everything else is refused: on Windows, a file: URL
// or a custom protocol handler (ms-msdt:, search-ms:, ...) can launch
// programs, so passing arbitrary URLs to shell.openExternal is one of the
// risks Electron's own security checklist warns about.
const ALLOWED_PROTOCOLS = new Set(['https:', 'http:', 'mailto:'])

export function isSafeExternalUrl(url: string): boolean {
  try {
    return ALLOWED_PROTOCOLS.has(new URL(url).protocol)
  } catch {
    return false
  }
}
