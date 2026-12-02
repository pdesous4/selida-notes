import { app } from 'electron'
import { join } from 'path'
import { promises as fs } from 'fs'
import type { LastOpenedDeck } from '../shared/deck'
import { isThemePreference, type ThemePreference } from '../shared/theme'
import { withDeckPage, type DeckPages } from './deck-pages'
import { savedZoomOrDefault } from '../shared/zoom'

interface AppConfig {
  libraryRoot?: string
  lastOpenedDeck?: LastOpenedDeck
  theme?: ThemePreference
  deckPages?: DeckPages
  // Whole-app zoom factor (1 = 100%), see main/zoom.ts.
  zoom?: number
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

// Also remembers the page as that deck's own position (see deck-pages.ts),
// so every existing "about to leave this deck" save keeps the per-deck
// memory up to date without a second call.
export async function setLastOpenedDeck(lastOpenedDeck: LastOpenedDeck): Promise<void> {
  const config = await readConfig()
  const { notesPath, page } = lastOpenedDeck
  const deckPages =
    page === undefined ? config.deckPages : withDeckPage(config.deckPages ?? {}, notesPath, page)
  await writeConfig({ ...config, lastOpenedDeck, deckPages })
}

// The slide you were last on in this particular deck, or null if it's
// never been left before. Falls back to the last-opened-deck record, which
// is all a config.json written before per-deck memory existed has.
export async function getDeckPage(notesPath: string): Promise<number | null> {
  const config = await readConfig()
  const remembered = config.deckPages?.[notesPath]
  if (typeof remembered === 'number') return remembered
  if (config.lastOpenedDeck?.notesPath === notesPath) return config.lastOpenedDeck.page ?? null
  return null
}

// Applies one of deck-pages.ts' rename/delete helpers to the stored map.
export async function updateDeckPages(update: (pages: DeckPages) => DeckPages): Promise<void> {
  const config = await readConfig()
  if (!config.deckPages) return
  await writeConfig({ ...config, deckPages: update(config.deckPages) })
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

// Like the theme, a bad or missing value falls back to 100% rather than
// failing to start.
export async function getZoomFactor(): Promise<number> {
  const config = await readConfig()
  return savedZoomOrDefault(config.zoom)
}

export async function setZoomFactor(zoom: number): Promise<void> {
  const config = await readConfig()
  await writeConfig({ ...config, zoom })
}
