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
import { readNotesFile, writeNotesFile, saveNoteImage, listNoteImages } from './notes-writer'
import { writeRecoverySnapshot, readRecoverySnapshot, clearRecoverySnapshot } from './recovery'
import { exportDeck, exportCourse } from './export-writer'
import { showInExplorer } from './show-in-explorer'
import {
  assertExtension,
  assertInsideLibrary,
  assertIsLibraryRoot,
  assertNotesFile
} from './library-guard'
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

  // Every handler below that takes a path checks it first (see
  // library-guard.ts): library paths must be inside the notes library, and
  // slide decks read from elsewhere must be PDF or PowerPoint files. The
  // page only ever sends such paths; this is so a compromised page can't
  // read, write or delete anything else on the disk.

  ipcMain.handle('library:listCourses', async (_event, rootPath: string): Promise<string[]> => {
    await assertIsLibraryRoot(rootPath)
    const entries = await fs.readdir(rootPath, { withFileTypes: true })
    return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  })

  ipcMain.handle(
    'library:listDecks',
    async (_event, coursePath: string): Promise<DeckSummary[]> => {
      await assertInsideLibrary(coursePath)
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

  // A deck to import can come from anywhere (Downloads, a course site), so
  // these check the file type rather than the folder.
  ipcMain.handle('import:convertToPdf', (_event, presentationPath: string): Promise<string> =>
    convertPresentationToPdf(
      assertExtension(presentationPath, ['.pptx', '.ppt']),
      join(app.getPath('temp'), 'selida-notes-convert')
    )
  )

  ipcMain.handle('import:readFileBytes', async (_event, filePath: string): Promise<Uint8Array> => {
    const buffer = await fs.readFile(assertExtension(filePath, ['.pdf']))
    return new Uint8Array(buffer)
  })

  ipcMain.handle(
    'import:createDeck',
    async (_event, request: ImportDeckRequest): Promise<ImportDeckResult> => {
      await assertIsLibraryRoot(request.rootPath)
      assertExtension(request.pdfPath, ['.pdf'])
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

  ipcMain.handle('library:renameCourse', async (_event, coursePath: string, newName: string) =>
    renameCourse(await assertInsideLibrary(coursePath), newName)
  )

  ipcMain.handle('library:deleteCourse', async (_event, coursePath: string) =>
    deleteCourse(await assertInsideLibrary(coursePath))
  )

  ipcMain.handle('library:renameDeck', async (_event, notesPath: string, newName: string) =>
    renameDeck(await assertNotesFile(notesPath), newName)
  )

  ipcMain.handle('library:deleteDeck', async (_event, notesPath: string) =>
    deleteDeck(await assertNotesFile(notesPath))
  )

  ipcMain.handle(
    'library:search',
    async (_event, libraryRoot: string, query: string): Promise<SearchResult[]> =>
      searchLibrary(await assertIsLibraryRoot(libraryRoot), query)
  )

  ipcMain.handle(
    'library:listBookmarks',
    async (_event, libraryRoot: string): Promise<LibraryBookmark[]> =>
      listLibraryBookmarks(await assertIsLibraryRoot(libraryRoot))
  )

  ipcMain.handle('notes:readFile', async (_event, notesPath: string): Promise<string> =>
    readNotesFile(await assertNotesFile(notesPath))
  )

  ipcMain.handle(
    'notes:writeFile',
    async (_event, notesPath: string, markdown: string): Promise<void> =>
      writeNotesFile(await assertNotesFile(notesPath), markdown)
  )

  ipcMain.handle(
    'assets:saveNoteImage',
    async (_event, coursePath: string, fileName: string, bytes: Uint8Array): Promise<string> =>
      saveNoteImage(await assertInsideLibrary(coursePath), fileName, bytes)
  )

  ipcMain.handle('assets:listNoteImages', async (_event, coursePath: string): Promise<string[]> =>
    listNoteImages(await assertInsideLibrary(coursePath))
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

  ipcMain.handle('export:deck', async (_event, notesPath: string): Promise<string> =>
    exportDeck(await assertNotesFile(notesPath))
  )

  ipcMain.handle('export:course', async (_event, coursePath: string): Promise<string> =>
    exportCourse(await assertInsideLibrary(coursePath))
  )

  ipcMain.handle('library:showInExplorer', (_event, targetPath: string): Promise<void> =>
    showInExplorer(targetPath)
  )

  // The "new version available" notice on Home (see main/update-check.ts).
  ipcMain.handle('update:getAvailable', (): Promise<AvailableUpdate | null> => getAvailableUpdate())
  ipcMain.handle('update:dismiss', (_event, version: string): Promise<void> =>
    dismissUpdate(String(version))
  )

  // Whole-app zoom - the keys and mouse wheel are handled in main/zoom.ts;
  // these are for the page's "110%" indicator, which resets on click.
  ipcMain.handle('zoom:get', (event): number => event.sender.getZoomFactor())
  ipcMain.handle('zoom:reset', (event): Promise<void> => applyZoom(event.sender, DEFAULT_ZOOM))

  ipcMain.handle(
    'deck:applyUpdate',
    (
      _event,
      notesPath: string,
      pdfPath: string,
      newSlides: ExtractedSlide[]
    ): Promise<ApplyDeckUpdateResult> =>
      assertNotesFile(notesPath).then((checked) =>
        applyDeckUpdate(checked, assertExtension(pdfPath, ['.pdf']), newSlides)
      )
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
