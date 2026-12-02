import { _electron as electron, type ElectronApplication } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

// Electron's userData dir (where config.json/libraryRoot lives) defaults to
// a real, persistent per-machine location. Without isolating it, e2e runs
// would read and overwrite the developer's actual app config.
//
// Pass an existing directory to simulate relaunching the same app instance
// (e.g. to test that closing and reopening the app restores its state).
//
// `env` adds environment variables for this launch (e.g. pointing the
// update check at a local server), on top of the test runner's own.
export async function launchIsolatedApp(
  userDataDir?: string,
  env?: Record<string, string>
): Promise<ElectronApplication> {
  const dir = userDataDir ?? mkdtempSync(join(tmpdir(), 'selida-userdata-'))
  return electron.launch({
    args: ['.', `--user-data-dir=${dir}`],
    ...(env ? { env: { ...process.env, ...env } as Record<string, string> } : {})
  })
}

export function createUserDataDir(): string {
  return mkdtempSync(join(tmpdir(), 'selida-userdata-'))
}
