import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { ImportDeckRequest, ImportDeckResult, ExtractedSlide } from '../shared/import-types'
import type { DeckSummary, LastOpenedDeck } from '../shared/deck'
import type { KeybindingOverrides } from '../shared/keybindings'
import type { SearchResult } from '../shared/search'
import type { LibraryBookmark } from '../shared/review'
import type { ApplyDeckUpdateResult } from '../shared/update-types'
import type { ThemePreference } from '../shared/theme'
import type { AvailableUpdate } from '../shared/version-check'

const api = {
  getLibraryRoot: (): Promise<string | null> => ipcRenderer.invoke('library:getRoot'),
  chooseLibraryRoot: (): Promise<string | null> => ipcRenderer.invoke('library:chooseRoot'),
  listCourses: (rootPath: string): Promise<string[]> =>
    ipcRenderer.invoke('library:listCourses', rootPath),
  listDecks: (coursePath: string): Promise<DeckSummary[]> =>
    ipcRenderer.invoke('library:listDecks', coursePath),
  getLastOpenedDeck: (): Promise<LastOpenedDeck | null> =>
    ipcRenderer.invoke('library:getLastOpenedDeck'),
  setLastOpenedDeck: (deck: LastOpenedDeck): Promise<void> =>
    ipcRenderer.invoke('library:setLastOpenedDeck', deck),
  getDeckPage: (notesPath: string): Promise<number | null> =>
    ipcRenderer.invoke('library:getDeckPage', notesPath),
  renameCourse: (coursePath: string, newName: string): Promise<string> =>
    ipcRenderer.invoke('library:renameCourse', coursePath, newName),
  deleteCourse: (coursePath: string): Promise<void> =>
    ipcRenderer.invoke('library:deleteCourse', coursePath),
  renameDeck: (notesPath: string, newName: string): Promise<string> =>
    ipcRenderer.invoke('library:renameDeck', notesPath, newName),
  deleteDeck: (notesPath: string): Promise<void> =>
    ipcRenderer.invoke('library:deleteDeck', notesPath),
  search: (libraryRoot: string, query: string): Promise<SearchResult[]> =>
    ipcRenderer.invoke('library:search', libraryRoot, query),
  listLibraryBookmarks: (libraryRoot: string): Promise<LibraryBookmark[]> =>
    ipcRenderer.invoke('library:listBookmarks', libraryRoot),
  pickDeckFile: (): Promise<string | null> => ipcRenderer.invoke('import:pickDeckFile'),
  convertToPdf: (presentationPath: string): Promise<string> =>
    ipcRenderer.invoke('import:convertToPdf', presentationPath),
  readFileBytes: (filePath: string): Promise<Uint8Array> =>
    ipcRenderer.invoke('import:readFileBytes', filePath),
  importDeck: (request: ImportDeckRequest): Promise<ImportDeckResult> =>
    ipcRenderer.invoke('import:createDeck', request),
  readNotesFile: (notesPath: string): Promise<string> =>
    ipcRenderer.invoke('notes:readFile', notesPath),
  writeNotesFile: (notesPath: string, markdown: string): Promise<void> =>
    ipcRenderer.invoke('notes:writeFile', notesPath, markdown),
  saveNoteImage: (coursePath: string, fileName: string, bytes: Uint8Array): Promise<string> =>
    ipcRenderer.invoke('assets:saveNoteImage', coursePath, fileName, bytes),
  writeRecoverySnapshot: (notesPath: string, markdown: string): Promise<void> =>
    ipcRenderer.invoke('recovery:write', notesPath, markdown),
  readRecoverySnapshot: (notesPath: string): Promise<string | null> =>
    ipcRenderer.invoke('recovery:read', notesPath),
  clearRecoverySnapshot: (notesPath: string): Promise<void> =>
    ipcRenderer.invoke('recovery:clear', notesPath),
  exportDeck: (notesPath: string): Promise<string> => ipcRenderer.invoke('export:deck', notesPath),
  exportCourse: (coursePath: string): Promise<string> =>
    ipcRenderer.invoke('export:course', coursePath),
  showInExplorer: (targetPath: string): Promise<void> =>
    ipcRenderer.invoke('library:showInExplorer', targetPath),
  applyDeckUpdate: (
    notesPath: string,
    pdfPath: string,
    newSlides: ExtractedSlide[]
  ): Promise<ApplyDeckUpdateResult> =>
    ipcRenderer.invoke('deck:applyUpdate', notesPath, pdfPath, newSlides),
  onFlushRequest: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('app:flush-before-close', listener)
    return () => ipcRenderer.removeListener('app:flush-before-close', listener)
  },
  notifyFlushed: (): void => ipcRenderer.send('app:flushed'),
  getKeybindingOverrides: (): Promise<KeybindingOverrides> =>
    ipcRenderer.invoke('keybindings:getOverrides'),
  getKeybindingsFilePath: (): Promise<string> => ipcRenderer.invoke('keybindings:getFilePath'),
  getThemePreference: (): Promise<ThemePreference> => ipcRenderer.invoke('theme:get'),
  setThemePreference: (theme: ThemePreference): Promise<void> =>
    ipcRenderer.invoke('theme:set', theme),
  // The path on disk of a file dropped onto the window. Pages no longer
  // get it from the File object itself, so this asks Electron. Empty for a
  // File that isn't on disk (e.g. one built in memory).
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),
  // Whole-app zoom (see main/zoom.ts): the current factor, a reset to 100%,
  // and a subscription to changes made with the keys or mouse wheel.
  getZoomFactor: (): Promise<number> => ipcRenderer.invoke('zoom:get'),
  resetZoom: (): Promise<void> => ipcRenderer.invoke('zoom:reset'),
  // The "new version available" notice on Home (see main/update-check.ts).
  getAvailableUpdate: (): Promise<AvailableUpdate | null> =>
    ipcRenderer.invoke('update:getAvailable'),
  dismissUpdate: (version: string): Promise<void> => ipcRenderer.invoke('update:dismiss', version),
  onZoomChanged: (callback: (factor: number) => void): (() => void) => {
    const listener = (_event: unknown, factor: number): void => callback(factor)
    ipcRenderer.on('zoom:changed', listener)
    return () => ipcRenderer.removeListener('zoom:changed', listener)
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
