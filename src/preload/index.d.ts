import { ElectronAPI } from '@electron-toolkit/preload'
import type { ImportDeckRequest, ImportDeckResult } from '../shared/import-types'

interface SelidaAPI {
  getLibraryRoot: () => Promise<string | null>
  chooseLibraryRoot: () => Promise<string | null>
  listCourses: (rootPath: string) => Promise<string[]>
  pickPdfFile: () => Promise<string | null>
  readFileBytes: (filePath: string) => Promise<Uint8Array>
  importDeck: (request: ImportDeckRequest) => Promise<ImportDeckResult>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: SelidaAPI
  }
}
