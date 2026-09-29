import { useCallback, useEffect, useRef, useState } from 'react'
import type { Editor, JSONContent } from '@tiptap/core'
import { renderPdfSlides } from './pdf-import'
import { NotesEditor } from './NotesEditor'
import { SlideViewer, type ViewerSlide } from './SlideViewer'
import { HotkeysGuide } from './HotkeysGuide'
import { LibrarySwitcher } from './LibrarySwitcher'
import { goToSlideSection, ensureSlideSectionEndsWithParagraph } from './tiptap/navigate'
import { notesDocumentToEditorContent, editorContentToNotesDocument } from './notes-doc-bridge'
import { joinPath, withoutExtension } from './join-path'
import { toAssetUrl } from '../../shared/asset-url'
import { slideAssetFileName } from '../../shared/slide-asset-path'
import { resolveKeybindings, type ResolvedKeybindings } from '../../shared/keybindings'
import {
  parseNotesDocument,
  serializeNotesDocument,
  sanitizeFileNamePart,
  type CaptureMode
} from '../../notes-format'
import type { NoteImageAttrs } from './tiptap/note-image'

function baseName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() ?? filePath
}

interface EditorScreen {
  kind: 'editor'
  coursePath: string
  notesPath: string
  course: string
  deck: string
  mode: CaptureMode
  content: JSONContent
  slides: ViewerSlide[]
}

interface DeckInfo {
  notesPath: string
  course: string
  deck: string
  mode: CaptureMode
}

function deckInfoFrom(screen: EditorScreen): DeckInfo {
  return {
    notesPath: screen.notesPath,
    course: screen.course,
    deck: screen.deck,
    mode: screen.mode
  }
}

type Screen =
  | { kind: 'loading' }
  | { kind: 'choose-library' }
  | { kind: 'import'; libraryRoot: string }
  | EditorScreen

type ImportStatus =
  | { kind: 'idle' }
  | { kind: 'rendering'; page: number; total: number }
  | { kind: 'writing' }
  | { kind: 'error'; message: string }

async function loadDeck(coursePath: string, notesPath: string): Promise<EditorScreen> {
  const markdown = await window.api.readNotesFile(notesPath)
  const doc = parseNotesDocument(markdown)
  const deckBaseName = sanitizeFileNamePart(withoutExtension(doc.deck))

  return {
    kind: 'editor',
    coursePath,
    notesPath,
    course: doc.course,
    deck: doc.deck,
    mode: doc.mode,
    content: notesDocumentToEditorContent(doc, coursePath),
    // Slide images always exist under this naming convention regardless of
    // mode, so the viewer doesn't depend on doc.slides[].imagePath (which
    // is empty for a continuous-mode slide with no pre-filled header).
    slides: doc.slides.map((slide) => ({
      page: slide.page,
      imageUrl: toAssetUrl(
        joinPath(coursePath, `assets/${slideAssetFileName(deckBaseName, slide.page)}`)
      )
    }))
  }
}

function App(): React.JSX.Element {
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' })
  const [course, setCourse] = useState('')
  const [mode, setMode] = useState<CaptureMode>('continuous')
  const [importStatus, setImportStatus] = useState<ImportStatus>({ kind: 'idle' })
  const [currentPage, setCurrentPage] = useState(1)
  const [slidesHidden, setSlidesHidden] = useState(false)
  const [keybindings, setKeybindings] = useState<ResolvedKeybindings>(() => resolveKeybindings({}))
  const [keybindingsFilePath, setKeybindingsFilePath] = useState<string | null>(null)
  const [libraryRoot, setLibraryRootState] = useState<string | null>(null)
  const [hasPreviousScreen, setHasPreviousScreen] = useState(false)

  const editorRef = useRef<Editor | null>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const deckInfoRef = useRef<DeckInfo | null>(null)
  // Set right before leaving an open deck to show the import screen, so
  // Cancel can put the student back where they were without re-reading
  // anything from disk (already-typed notes are only ever in memory until
  // the next autosave/flush).
  const previousEditorScreenRef = useRef<EditorScreen | null>(null)

  useEffect(() => {
    async function init(): Promise<void> {
      const root = await window.api.getLibraryRoot()
      if (!root) {
        setScreen({ kind: 'choose-library' })
        return
      }
      setLibraryRootState(root)

      const last = await window.api.getLastOpenedDeck()
      if (last) {
        try {
          const editorScreen = await loadDeck(last.coursePath, last.notesPath)
          deckInfoRef.current = deckInfoFrom(editorScreen)
          setCurrentPage(editorScreen.slides[0]?.page ?? 1)
          setScreen(editorScreen)
          return
        } catch {
          // Last deck's files may have moved or been deleted - fall through to import.
        }
      }

      setScreen({ kind: 'import', libraryRoot: root })
    }

    init()
  }, [])

  useEffect(() => {
    async function loadKeybindings(): Promise<void> {
      const [overrides, filePath] = await Promise.all([
        window.api.getKeybindingOverrides(),
        window.api.getKeybindingsFilePath()
      ])
      setKeybindings(resolveKeybindings(overrides))
      setKeybindingsFilePath(filePath)
    }

    loadKeybindings()
  }, [])

  const saveNow = useCallback(async (): Promise<void> => {
    const editor = editorRef.current
    const info = deckInfoRef.current
    if (!editor || !info) return

    const doc = editorContentToNotesDocument(editor, info.course, info.deck, info.mode)
    await window.api.writeNotesFile(info.notesPath, serializeNotesDocument(doc))
  }, [])

  const scheduleSave = useCallback((): void => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      saveNow()
    }, 1500)
  }, [saveNow])

  // Cancels any pending debounced autosave before flushing, so a stale
  // timer can't fire later with refs that have since moved on to a
  // different deck's editor/info (see close-flush and deck-switching).
  const flushNow = useCallback(async (): Promise<void> => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    await saveNow()
  }, [saveNow])

  useEffect(() => {
    return window.api.onFlushRequest(() => {
      flushNow().finally(() => window.api.notifyFlushed())
    })
  }, [flushNow])

  async function chooseLibraryRoot(): Promise<void> {
    const root = await window.api.chooseLibraryRoot()
    if (root) {
      setLibraryRootState(root)
      setScreen({ kind: 'import', libraryRoot: root })
    }
  }

  async function startImport(): Promise<void> {
    if (screen.kind !== 'import' || course.trim().length === 0) return
    const libraryRoot = screen.libraryRoot

    try {
      const pdfPath = await window.api.pickPdfFile()
      if (!pdfPath) return

      const pdfBytes = await window.api.readFileBytes(pdfPath)

      setImportStatus({ kind: 'rendering', page: 0, total: 0 })
      const slides = await renderPdfSlides(pdfBytes, (page, total) =>
        setImportStatus({ kind: 'rendering', page, total })
      )

      setImportStatus({ kind: 'writing' })
      const result = await window.api.importDeck({
        rootPath: libraryRoot,
        course: course.trim(),
        deckFileName: baseName(pdfPath),
        pdfPath,
        mode,
        slides
      })

      const editorScreen = await loadDeck(result.coursePath, result.notesPath)
      deckInfoRef.current = deckInfoFrom(editorScreen)
      setCurrentPage(editorScreen.slides[0]?.page ?? 1)
      setImportStatus({ kind: 'idle' })
      previousEditorScreenRef.current = null
      setHasPreviousScreen(false)
      setScreen(editorScreen)
    } catch (error) {
      setImportStatus({
        kind: 'error',
        message: error instanceof Error ? error.message : String(error)
      })
    }
  }

  function handleNavigate(page: number): void {
    setCurrentPage(page)
    if (editorRef.current) goToSlideSection(editorRef.current, page)
  }

  // The reverse direction: as the student's cursor moves between sections
  // (typing, clicking, arrow keys), the slide viewer follows along. Doesn't
  // touch the editor itself, so it can't fight with goToSlideSection.
  function handleCursorSlideChange(page: number): void {
    setCurrentPage(page)
  }

  async function handleSnip(png: Uint8Array): Promise<void> {
    if (screen.kind !== 'editor') return
    const editor = editorRef.current
    if (!editor) return

    const deckBaseName = sanitizeFileNamePart(withoutExtension(screen.deck))
    const fileName = `${deckBaseName}-snip-${currentPage}-${Date.now()}.png`
    const relativePath = await window.api.saveSnipImage(screen.coursePath, fileName, png)

    goToSlideSection(editor, currentPage)
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'noteImage',
        attrs: {
          path: relativePath,
          alt: `snip from slide ${currentPage}`,
          url: toAssetUrl(joinPath(screen.coursePath, relativePath))
        } satisfies NoteImageAttrs
      })
      .run()
    // Without this, a second snip on the same slide can't find a valid
    // cursor position to land on (see ensureSlideSectionEndsWithParagraph).
    ensureSlideSectionEndsWithParagraph(editor, currentPage)
  }

  async function handleOpenDeck(coursePath: string, notesPath: string): Promise<void> {
    if (screen.kind === 'editor') await flushNow()

    const editorScreen = await loadDeck(coursePath, notesPath)
    deckInfoRef.current = deckInfoFrom(editorScreen)
    await window.api.setLastOpenedDeck({ coursePath, notesPath })
    setCurrentPage(editorScreen.slides[0]?.page ?? 1)
    previousEditorScreenRef.current = null
    setHasPreviousScreen(false)
    setScreen(editorScreen)
  }

  async function handleShowImport(): Promise<void> {
    if (!libraryRoot) return
    if (screen.kind === 'editor') {
      await flushNow()
      previousEditorScreenRef.current = screen
      setHasPreviousScreen(true)
    }
    setCourse('')
    setImportStatus({ kind: 'idle' })
    setScreen({ kind: 'import', libraryRoot })
  }

  function handleCancelImport(): void {
    const previous = previousEditorScreenRef.current
    if (!previous) return
    deckInfoRef.current = deckInfoFrom(previous)
    previousEditorScreenRef.current = null
    setHasPreviousScreen(false)
    setScreen(previous)
  }

  if (screen.kind === 'loading') {
    return (
      <div className="app-placeholder">
        <h1>Selida Notes</h1>
      </div>
    )
  }

  if (screen.kind === 'choose-library') {
    return (
      <div className="app-placeholder">
        <h1>Selida Notes</h1>
        <p>Choose a folder where your courses and notes will be stored.</p>
        <button onClick={chooseLibraryRoot}>Choose library folder</button>
      </div>
    )
  }

  if (screen.kind === 'import') {
    return (
      <div className="app-placeholder">
        <h1>Selida Notes</h1>
        <p>Library: {screen.libraryRoot}</p>
        <input
          type="text"
          placeholder="Course name (e.g. CS101)"
          value={course}
          onChange={(e) => setCourse(e.target.value)}
        />
        <fieldset className="capture-mode-choice">
          <legend>Notes mode</legend>
          <label>
            <input
              type="radio"
              name="capture-mode"
              value="continuous"
              checked={mode === 'continuous'}
              onChange={() => setMode('continuous')}
            />
            Continuous notes - starts empty; snip what you want from a slide
          </label>
          <label>
            <input
              type="radio"
              name="capture-mode"
              value="slide-by-slide"
              checked={mode === 'slide-by-slide'}
              onChange={() => setMode('slide-by-slide')}
            />
            Slide by slide - every slide&apos;s image and text pre-filled
          </label>
        </fieldset>
        <button onClick={startImport} disabled={course.trim().length === 0}>
          Import PDF deck
        </button>
        {hasPreviousScreen && <button onClick={handleCancelImport}>Cancel</button>}
        {importStatus.kind === 'rendering' && (
          <p>
            Rendering slide {importStatus.page} of {importStatus.total || '?'}...
          </p>
        )}
        {importStatus.kind === 'writing' && <p>Writing notes file...</p>}
        {importStatus.kind === 'error' && <p role="alert">Error: {importStatus.message}</p>}
      </div>
    )
  }

  return (
    <div className="editor-screen">
      <HotkeysGuide keybindings={keybindings} configFilePath={keybindingsFilePath} />
      <div className="top-left-controls">
        <button
          className="slide-panel-toggle"
          onClick={() => setSlidesHidden((value) => !value)}
          aria-pressed={slidesHidden}
        >
          {slidesHidden ? 'Show slides' : 'Hide slides'}
        </button>
        {libraryRoot && (
          <LibrarySwitcher
            libraryRoot={libraryRoot}
            currentCourse={screen.course}
            currentDeck={withoutExtension(baseName(screen.notesPath))}
            onOpenDeck={handleOpenDeck}
            onImportNewDeck={handleShowImport}
          />
        )}
      </div>
      <SlideViewer
        slides={screen.slides}
        currentPage={currentPage}
        keybindings={keybindings}
        hidden={slidesHidden}
        onNavigate={handleNavigate}
        onSnip={handleSnip}
      />
      <NotesEditor
        // Switching decks without an intervening screen change (the
        // library switcher's open-a-different-deck path) would otherwise
        // leave this mounted across the switch - TipTap's useEditor only
        // honors `initialContent` at mount, so the editor would silently
        // keep showing the previous deck's content. Keying on notesPath
        // forces a real remount whenever the open deck changes.
        key={screen.notesPath}
        initialContent={screen.content}
        onReady={(editor) => {
          editorRef.current = editor
        }}
        onChange={scheduleSave}
        onCursorSlideChange={handleCursorSlideChange}
      />
    </div>
  )
}

export default App
