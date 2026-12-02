// The "a new version is available" check (see main/update-check.ts). Pure
// functions, so the rules are easy to test without a network.

// Where releases are published. Kept to this one repository on purpose:
// the notice only ever links somewhere under it.
export const RELEASES_REPOSITORY = 'pdesous4/selida-notes'
export const LATEST_RELEASE_API = `https://api.github.com/repos/${RELEASES_REPOSITORY}/releases/latest`
const RELEASES_PAGE_PREFIX = `https://github.com/${RELEASES_REPOSITORY}/releases/`

export interface AvailableUpdate {
  version: string
  url: string
}

// "v1.2.3" or "1.2.3" -> [1, 2, 3]; null for anything else, including
// pre-release versions like "1.3.0-beta.1" (only full releases are offered).
function parseVersion(version: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version.trim())
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseVersion(candidate)
  const b = parseVersion(current)
  if (a === null || b === null) return false
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i]
  }
  return false
}

// Reads GitHub's "latest release" response. Returns the update to offer,
// or null if there's nothing newer - or if the response isn't what's
// expected, or its link points anywhere but this repository's releases.
export function updateFromLatestRelease(
  release: unknown,
  currentVersion: string
): AvailableUpdate | null {
  if (typeof release !== 'object' || release === null) return null
  const { tag_name: tag, html_url: url } = release as { tag_name?: unknown; html_url?: unknown }
  if (typeof tag !== 'string' || typeof url !== 'string') return null
  if (!url.startsWith(RELEASES_PAGE_PREFIX)) return null
  if (!isNewerVersion(tag, currentVersion)) return null
  return { version: tag.replace(/^v/, ''), url }
}

const DAY_MS = 24 * 60 * 60 * 1000

// At most one check a day, so the app doesn't ask GitHub on every launch.
export function isUpdateCheckDue(lastCheckedAt: number | undefined, now: number): boolean {
  return lastCheckedAt === undefined || now - lastCheckedAt >= DAY_MS || now < lastCheckedAt
}
