import { ElectronAPI } from '@electron-toolkit/preload'
import type { ImportDeckRequest, ImportDeckResult } from '../shared/import-types'
import type { LastOpenedDeck } from '../shared/deck'

interface SelidaAPI {
  getLibraryRoot: () => Promise<string | null>
  chooseLibraryRoot: () => Promise<string | null>
  listCourses: (rootPath: string) => Promise<string[]>
  getLastOpenedDeck: () => Promise<LastOpenedDeck | null>
  setLastOpenedDeck: (deck: LastOpenedDeck) => Promise<void>
  pickPdfFile: () => Promise<string | null>
  readFileBytes: (filePath: string) => Promise<Uint8Array>
  importDeck: (request: ImportDeckRequest) => Promise<ImportDeckResult>
  readNotesFile: (notesPath: string) => Promise<string>
  writeNotesFile: (notesPath: string, markdown: string) => Promise<void>
  saveSnipImage: (coursePath: string, fileName: string, png: Uint8Array) => Promise<string>
  onFlushRequest: (callback: () => void) => () => void
  notifyFlushed: () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: SelidaAPI
  }
}
