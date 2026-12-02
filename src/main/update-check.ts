import { app, net } from 'electron'
import { readConfig, updateConfig } from './config'
import {
  LATEST_RELEASE_API,
  isNewerVersion,
  isUpdateCheckDue,
  updateFromLatestRelease,
  type AvailableUpdate
} from '../shared/version-check'

// "A new version is available": asks GitHub for the latest release, at
// most once a day, and offers it on Home with a link to download it.
// Nothing is downloaded or installed automatically (decided 2026-12-02).
//
// Only an installed copy checks - running from source (development, the
// e2e tests) never contacts GitHub. Tests point the check at a local
// server instead, through this variable.
const FEED_URL_OVERRIDE = 'SELIDA_UPDATE_FEED_URL'

function feedUrl(): string | null {
  const override = process.env[FEED_URL_OVERRIDE]
  if (override) return override
  return app.isPackaged ? LATEST_RELEASE_API : null
}

async function checkForUpdate(): Promise<void> {
  const url = feedUrl()
  if (url === null) return

  const config = await readConfig()
  const overridden = Boolean(process.env[FEED_URL_OVERRIDE])
  if (!overridden && !isUpdateCheckDue(config.lastUpdateCheck, Date.now())) return

  let update: AvailableUpdate | null
  try {
    const response = await net.fetch(url, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Selida-Notes' }
    })
    if (!response.ok) return
    update = updateFromLatestRelease(await response.json(), app.getVersion())
  } catch {
    // Offline, or GitHub unreachable: say nothing and try again next time.
    return
  }

  await updateConfig((config) => ({
    ...config,
    lastUpdateCheck: Date.now(),
    availableUpdate: update ?? undefined
  }))
}

// One check per app run, started by the first request for it.
let checking: Promise<void> | null = null

// The update to offer, if any: newer than what's installed (it may have
// been installed since the check) and not dismissed by the student.
export async function getAvailableUpdate(): Promise<AvailableUpdate | null> {
  checking ??= checkForUpdate()
  await checking
  const config = await readConfig()
  const update = config.availableUpdate
  if (!update || update.version === config.dismissedUpdateVersion) return null
  if (!isNewerVersion(update.version, app.getVersion())) return null
  return update
}

// "Not now" on the notice: that version isn't offered again, a newer one is.
export function dismissUpdate(version: string): Promise<void> {
  return updateConfig((config) => ({ ...config, dismissedUpdateVersion: version }))
}
