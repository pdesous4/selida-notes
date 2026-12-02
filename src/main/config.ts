import { app } from 'electron'
import { join } from 'path'
import { promises as fs } from 'fs'
import type { LastOpenedDeck } from '../shared/deck'
import { isThemePreference, type ThemePreference } from '../shared/theme'

interface AppConfig {
  libraryRoot?: string
  lastOpenedDeck?: LastOpenedDeck
  theme?: ThemePreference
}

function configPath(): string {
  return join(app.getPath('userData'), 'config.json')
}

export async function readConfig(): Promise<AppConfig> {
  try {
    const raw = await fs.readFile(configPath(), 'utf-8')
    return JSON.parse(raw) as AppConfig
  } catch {
    return {}
  }
}

export async function writeConfig(config: AppConfig): Promise<void> {
  await fs.writeFile(configPath(), JSON.stringify(config, null, 2), 'utf-8')
}

export async function getLibraryRoot(): Promise<string | null> {
  const config = await readConfig()
  return config.libraryRoot ?? null
}

export async function setLibraryRoot(libraryRoot: string): Promise<void> {
  const config = await readConfig()
  await writeConfig({ ...config, libraryRoot })
}

export async function getLastOpenedDeck(): Promise<LastOpenedDeck | null> {
  const config = await readConfig()
  return config.lastOpenedDeck ?? null
}

export async function setLastOpenedDeck(lastOpenedDeck: LastOpenedDeck): Promise<void> {
  const config = await readConfig()
  await writeConfig({ ...config, lastOpenedDeck })
}

// Used when the last-opened deck (or its course) is renamed or deleted, so
// a stale path isn't left behind for the next launch to fail on.
export async function clearLastOpenedDeck(): Promise<void> {
  const config = await readConfig()
  delete config.lastOpenedDeck
  await writeConfig(config)
}

// Falls back to following Windows for a missing or hand-edited bad value,
// rather than failing to start over a cosmetic setting.
export async function getThemePreference(): Promise<ThemePreference> {
  const config = await readConfig()
  return isThemePreference(config.theme) ? config.theme : 'system'
}

export async function setThemePreference(theme: ThemePreference): Promise<void> {
  const config = await readConfig()
  await writeConfig({ ...config, theme })
}
