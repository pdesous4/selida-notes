import { _electron as electron, type ElectronApplication } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

// Electron's userData dir (where config.json/libraryRoot lives) defaults to
// a real, persistent per-machine location. Without isolating it, e2e runs
// would read and overwrite the developer's actual app config.
export async function launchIsolatedApp(): Promise<ElectronApplication> {
  const userDataDir = mkdtempSync(join(tmpdir(), 'selida-userdata-'))
  return electron.launch({ args: ['.', `--user-data-dir=${userDataDir}`] })
}
