import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { ImportDeckRequest, ImportDeckResult } from '../shared/import-types'

const api = {
  getLibraryRoot: (): Promise<string | null> => ipcRenderer.invoke('library:getRoot'),
  chooseLibraryRoot: (): Promise<string | null> => ipcRenderer.invoke('library:chooseRoot'),
  listCourses: (rootPath: string): Promise<string[]> =>
    ipcRenderer.invoke('library:listCourses', rootPath),
  pickPdfFile: (): Promise<string | null> => ipcRenderer.invoke('import:pickPdfFile'),
  readFileBytes: (filePath: string): Promise<Uint8Array> =>
    ipcRenderer.invoke('import:readFileBytes', filePath),
  importDeck: (request: ImportDeckRequest): Promise<ImportDeckResult> =>
    ipcRenderer.invoke('import:createDeck', request)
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
