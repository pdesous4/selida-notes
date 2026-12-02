import { app } from 'electron'
import { join } from 'path'
import { promises as fs } from 'fs'
import type { LastOpenedDeck } from '../shared/deck'
import { isThemePreference, type ThemePreference } from '../shared/theme'
import { withDeckPage, type DeckPages } from './deck-pages'
import { savedZoomOrDefault } from '../shared/zoom'
import type { AvailableUpdate } from '../shared/version-check'
import { writeFileAtomic } from './fs-atomic'

export interface AppConfig {
  libraryRoot?: string
  lastOpenedDeck?: LastOpenedDeck
  theme?: ThemePreference
  deckPages?: DeckPages
  // Whole-app zoom factor (1 = 100%), see main/zoom.ts.
  zoom?: number
  // The "new version available" check (see main/update-check.ts): when it
  // last asked GitHub, what it found, and a version the student dismissed.
  lastUpdateCheck?: number
  availableUpdate?: AvailableUpdate
  dismissedUpdateVersion?: string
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

// Every change to config.json goes through here, one at a time. Each
// setting is saved by reading the whole file, changing one field and
// writing it all back, so two saves overlapping (say, the zoom and the
// last-opened slide while the app closes) could otherwise each write back
// the other's stale copy and silently lose a setting. The write itself is
// atomic, like the notes', so a crash mid-write can't leave the file
// half-written.
let pendingUpdate: Promise<void> = Promise.resolve()

export function updateConfig(change: (config: AppConfig) => AppConfig): Promise<void> {
  const run = async (): Promise<void> => {
    const updated = change(await readConfig())
    await writeFileAtomic(configPath(), Buffer.from(JSON.stringify(updated, null, 2), 'utf-8'))
  }
  // Run after the previous update whether it succeeded or not, and hand
  // this one's own outcome back to its caller.
  const result = pendingUpdate.then(run, run)
  pendingUpdate = result.catch(() => {})
  return result
}

export async function getLibraryRoot(): Promise<string | null> {
  const config = await readConfig()
  return config.libraryRoot ?? null
}

export function setLibraryRoot(libraryRoot: string): Promise<void> {
  return updateConfig((config) => ({ ...config, libraryRoot }))
}

export async function getLastOpenedDeck(): Promise<LastOpenedDeck | null> {
  const config = await readConfig()
  return config.lastOpenedDeck ?? null
}

// Also remembers the page as that deck's own position (see deck-pages.ts),
// so every existing "about to leave this deck" save keeps the per-deck
// memory up to date without a second call.
export function setLastOpenedDeck(lastOpenedDeck: LastOpenedDeck): Promise<void> {
  return updateConfig((config) => {
    const { notesPath, page } = lastOpenedDeck
    const deckPages =
      page === undefined ? config.deckPages : withDeckPage(config.deckPages ?? {}, notesPath, page)
    return { ...config, lastOpenedDeck, deckPages }
  })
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
export function updateDeckPages(update: (pages: DeckPages) => DeckPages): Promise<void> {
  return updateConfig((config) =>
    config.deckPages ? { ...config, deckPages: update(config.deckPages) } : config
  )
}

// Used when the last-opened deck (or its course) is renamed or deleted, so
// a stale path isn't left behind for the next launch to fail on.
export function clearLastOpenedDeck(): Promise<void> {
  return updateConfig((config) => ({ ...config, lastOpenedDeck: undefined }))
}

// Falls back to following Windows for a missing or hand-edited bad value,
// rather than failing to start over a cosmetic setting.
export async function getThemePreference(): Promise<ThemePreference> {
  const config = await readConfig()
  return isThemePreference(config.theme) ? config.theme : 'system'
}

export function setThemePreference(theme: ThemePreference): Promise<void> {
  return updateConfig((config) => ({ ...config, theme }))
}

// Like the theme, a bad or missing value falls back to 100% rather than
// failing to start.
export async function getZoomFactor(): Promise<number> {
  const config = await readConfig()
  return savedZoomOrDefault(config.zoom)
}

export function setZoomFactor(zoom: number): Promise<void> {
  return updateConfig((config) => ({ ...config, zoom }))
}
