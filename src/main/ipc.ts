import { ipcMain, dialog, app, BrowserWindow, nativeTheme } from 'electron'
import { promises as fs } from 'fs'
import { join, basename, extname } from 'path'
import {
  getLibraryRoot,
  setLibraryRoot,
  getLastOpenedDeck,
  setLastOpenedDeck,
  getDeckPage,
  getThemePreference,
  setThemePreference
} from './config'
import { importDeck } from './import-writer'
import { renameCourse, deleteCourse, renameDeck, deleteDeck } from './library-writer'
import { readNotesFile, writeNotesFile, saveNoteImage } from './notes-writer'
import { writeRecoverySnapshot, readRecoverySnapshot, clearRecoverySnapshot } from './recovery'
import { exportDeck, exportCourse } from './export-writer'
import { showInExplorer } from './show-in-explorer'
import { applyZoom } from './zoom'
import { getAvailableUpdate, dismissUpdate } from './update-check'
import type { AvailableUpdate } from '../shared/version-check'
import { DEFAULT_ZOOM } from '../shared/zoom'
import { applyDeckUpdate } from './update-writer'
import { convertPresentationToPdf } from './pptx-convert'
import { readOrCreateKeybindings, keybindingsFilePath } from './keybindings-file'
import { searchLibrary } from './search'
import { listLibraryBookmarks } from './library-review'
import type { ImportDeckRequest, ImportDeckResult, ExtractedSlide } from '../shared/import-types'
import type { ApplyDeckUpdateResult } from '../shared/update-types'
import type { DeckSummary, LastOpenedDeck } from '../shared/deck'
import type { KeybindingOverrides } from '../shared/keybindings'
import type { SearchResult } from '../shared/search'
import type { LibraryBookmark } from '../shared/review'
import { isThemePreference, type ThemePreference } from '../shared/theme'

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

  ipcMain.handle(
    'library:listDecks',
    async (_event, coursePath: string): Promise<DeckSummary[]> => {
      const entries = await fs.readdir(coursePath, { withFileTypes: true })
      return entries
        .filter((entry) => entry.isFile() && extname(entry.name) === '.md')
        .map((entry) => ({
          coursePath,
          notesPath: join(coursePath, entry.name),
          deckName: basename(entry.name, '.md')
        }))
    }
  )

  ipcMain.handle('import:pickDeckFile', async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a slide deck',
      filters: [
        { name: 'Slide decks', extensions: ['pdf', 'pptx', 'ppt'] },
        { name: 'PDF', extensions: ['pdf'] },
        { name: 'PowerPoint', extensions: ['pptx', 'ppt'] }
      ],
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle('import:convertToPdf', (_event, presentationPath: string): Promise<string> =>
    convertPresentationToPdf(presentationPath, join(app.getPath('temp'), 'selida-notes-convert'))
  )

  ipcMain.handle('import:readFileBytes', async (_event, filePath: string): Promise<Uint8Array> => {
    const buffer = await fs.readFile(filePath)
    return new Uint8Array(buffer)
  })

  ipcMain.handle(
    'import:createDeck',
    async (_event, request: ImportDeckRequest): Promise<ImportDeckResult> => {
      const result = await importDeck(request)
      await setLastOpenedDeck(result)
      return result
    }
  )

  ipcMain.handle('library:getLastOpenedDeck', () => getLastOpenedDeck())

  ipcMain.handle('library:getDeckPage', (_event, notesPath: string) => getDeckPage(notesPath))

  ipcMain.handle('library:setLastOpenedDeck', (_event, deck: LastOpenedDeck) =>
    setLastOpenedDeck(deck)
  )

  ipcMain.handle('library:renameCourse', (_event, coursePath: string, newName: string) =>
    renameCourse(coursePath, newName)
  )

  ipcMain.handle('library:deleteCourse', (_event, coursePath: string) => deleteCourse(coursePath))

  ipcMain.handle('library:renameDeck', (_event, notesPath: string, newName: string) =>
    renameDeck(notesPath, newName)
  )

  ipcMain.handle('library:deleteDeck', (_event, notesPath: string) => deleteDeck(notesPath))

  ipcMain.handle(
    'library:search',
    (_event, libraryRoot: string, query: string): Promise<SearchResult[]> =>
      searchLibrary(libraryRoot, query)
  )

  ipcMain.handle(
    'library:listBookmarks',
    (_event, libraryRoot: string): Promise<LibraryBookmark[]> => listLibraryBookmarks(libraryRoot)
  )

  ipcMain.handle('notes:readFile', (_event, notesPath: string): Promise<string> =>
    readNotesFile(notesPath)
  )

  ipcMain.handle('notes:writeFile', (_event, notesPath: string, markdown: string): Promise<void> =>
    writeNotesFile(notesPath, markdown)
  )

  ipcMain.handle(
    'assets:saveNoteImage',
    (_event, coursePath: string, fileName: string, bytes: Uint8Array): Promise<string> =>
      saveNoteImage(coursePath, fileName, bytes)
  )

  ipcMain.handle('recovery:write', (_event, notesPath: string, markdown: string): Promise<void> =>
    writeRecoverySnapshot(notesPath, markdown)
  )

  ipcMain.handle('recovery:read', (_event, notesPath: string): Promise<string | null> =>
    readRecoverySnapshot(notesPath)
  )

  ipcMain.handle('recovery:clear', (_event, notesPath: string): Promise<void> =>
    clearRecoverySnapshot(notesPath)
  )

  ipcMain.handle('export:deck', (_event, notesPath: string): Promise<string> =>
    exportDeck(notesPath)
  )

  ipcMain.handle('export:course', (_event, coursePath: string): Promise<string> =>
    exportCourse(coursePath)
  )

  ipcMain.handle('library:showInExplorer', (_event, targetPath: string): Promise<void> =>
    showInExplorer(targetPath)
  )

  // Whole-app zoom - the keys and mouse wheel are handled in main/zoom.ts;
  // these are for the page's "110%" indicator, which resets on click.
  ipcMain.handle('update:getAvailable', (): Promise<AvailableUpdate | null> => getAvailableUpdate())
  ipcMain.handle('update:dismiss', (_event, version: string): Promise<void> =>
    dismissUpdate(String(version))
  )

  ipcMain.handle('zoom:get', (event): number => event.sender.getZoomFactor())
  ipcMain.handle('zoom:reset', (event): Promise<void> => applyZoom(event.sender, DEFAULT_ZOOM))

  ipcMain.handle(
    'deck:applyUpdate',
    (
      _event,
      notesPath: string,
      pdfPath: string,
      newSlides: ExtractedSlide[]
    ): Promise<ApplyDeckUpdateResult> => applyDeckUpdate(notesPath, pdfPath, newSlides)
  )

  ipcMain.handle('keybindings:getOverrides', (): Promise<KeybindingOverrides> =>
    readOrCreateKeybindings()
  )

  ipcMain.handle('keybindings:getFilePath', (): string => keybindingsFilePath())

  ipcMain.handle('theme:get', (): Promise<ThemePreference> => getThemePreference())

  // Setting nativeTheme.themeSource is what actually switches the theme:
  // Chromium then reports the chosen scheme to the page's
  // prefers-color-scheme media query, so the CSS needs no separate toggle.
  ipcMain.handle('theme:set', async (_event, theme: unknown): Promise<void> => {
    if (!isThemePreference(theme)) throw new Error(`Unknown theme: ${String(theme)}`)
    nativeTheme.themeSource = theme
    await setThemePreference(theme)
  })
}
