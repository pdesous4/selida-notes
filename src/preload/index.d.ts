import { ElectronAPI } from '@electron-toolkit/preload'
import type { ImportDeckRequest, ImportDeckResult, ExtractedSlide } from '../shared/import-types'
import type { DeckSummary, LastOpenedDeck } from '../shared/deck'
import type { KeybindingOverrides } from '../shared/keybindings'
import type { SearchResult } from '../shared/search'
import type { LibraryBookmark } from '../shared/review'
import type { ApplyDeckUpdateResult } from '../shared/update-types'
import type { ThemePreference } from '../shared/theme'
import type { AvailableUpdate } from '../shared/version-check'

interface SelidaAPI {
  getLibraryRoot: () => Promise<string | null>
  chooseLibraryRoot: () => Promise<string | null>
  listCourses: (rootPath: string) => Promise<string[]>
  listDecks: (coursePath: string) => Promise<DeckSummary[]>
  getLastOpenedDeck: () => Promise<LastOpenedDeck | null>
  setLastOpenedDeck: (deck: LastOpenedDeck) => Promise<void>
  getDeckPage: (notesPath: string) => Promise<number | null>
  renameCourse: (coursePath: string, newName: string) => Promise<string>
  deleteCourse: (coursePath: string) => Promise<void>
  renameDeck: (notesPath: string, newName: string) => Promise<string>
  deleteDeck: (notesPath: string) => Promise<void>
  search: (libraryRoot: string, query: string) => Promise<SearchResult[]>
  listLibraryBookmarks: (libraryRoot: string) => Promise<LibraryBookmark[]>
  pickDeckFile: () => Promise<string | null>
  convertToPdf: (presentationPath: string) => Promise<string>
  readFileBytes: (filePath: string) => Promise<Uint8Array>
  importDeck: (request: ImportDeckRequest) => Promise<ImportDeckResult>
  readNotesFile: (notesPath: string) => Promise<string>
  writeNotesFile: (notesPath: string, markdown: string) => Promise<void>
  saveNoteImage: (coursePath: string, fileName: string, bytes: Uint8Array) => Promise<string>
  writeRecoverySnapshot: (notesPath: string, markdown: string) => Promise<void>
  readRecoverySnapshot: (notesPath: string) => Promise<string | null>
  clearRecoverySnapshot: (notesPath: string) => Promise<void>
  exportDeck: (notesPath: string) => Promise<string>
  exportCourse: (coursePath: string) => Promise<string>
  showInExplorer: (targetPath: string) => Promise<void>
  applyDeckUpdate: (
    notesPath: string,
    pdfPath: string,
    newSlides: ExtractedSlide[]
  ) => Promise<ApplyDeckUpdateResult>
  onFlushRequest: (callback: () => void) => () => void
  notifyFlushed: () => void
  getKeybindingOverrides: () => Promise<KeybindingOverrides>
  getKeybindingsFilePath: () => Promise<string>
  getThemePreference: () => Promise<ThemePreference>
  setThemePreference: (theme: ThemePreference) => Promise<void>
  getPathForFile: (file: File) => string
  getZoomFactor: () => Promise<number>
  resetZoom: () => Promise<void>
  getAvailableUpdate: () => Promise<AvailableUpdate | null>
  dismissUpdate: (version: string) => Promise<void>
  onZoomChanged: (callback: (factor: number) => void) => () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: SelidaAPI
  }
}
