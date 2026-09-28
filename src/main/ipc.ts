import { ipcMain, dialog, BrowserWindow } from 'electron'
import { promises as fs } from 'fs'
import { getLibraryRoot, setLibraryRoot } from './config'
import { importDeck } from './import-writer'
import type { ImportDeckRequest, ImportDeckResult } from '../shared/import-types'

export function registerIpcHandlers(mainWindow: BrowserWindow): void {
  ipcMain.handle('library:getRoot', () => getLibraryRoot())

  ipcMain.handle('library:chooseRoot', async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose your notes library folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null

    const root = result.filePaths[0]
    await setLibraryRoot(root)
    return root
  })

  ipcMain.handle('library:listCourses', async (_event, rootPath: string): Promise<string[]> => {
    const entries = await fs.readdir(rootPath, { withFileTypes: true })
    return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  })

  ipcMain.handle('import:pickPdfFile', async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a slide deck',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle('import:readFileBytes', async (_event, filePath: string): Promise<Uint8Array> => {
    const buffer = await fs.readFile(filePath)
    return new Uint8Array(buffer)
  })

  ipcMain.handle(
    'import:createDeck',
    (_event, request: ImportDeckRequest): Promise<ImportDeckResult> => importDeck(request)
  )
}
