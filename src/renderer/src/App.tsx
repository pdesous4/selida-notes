import { useCallback, useEffect, useRef, useState } from 'react'
import type { Editor, JSONContent } from '@tiptap/core'
import { renderPdfSlides } from './pdf-import'
import { NotesEditor } from './NotesEditor'
import { SlideViewer, type ViewerSlide } from './SlideViewer'
import { goToSlideSection } from './tiptap/navigate'
import { notesDocumentToEditorContent, editorContentToNotesDocument } from './notes-doc-bridge'
import { joinPath, withoutExtension } from './join-path'
import { toAssetUrl } from '../../shared/asset-url'
import {
  parseNotesDocument,
  serializeNotesDocument,
  sanitizeFileNamePart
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
  content: JSONContent
  slides: ViewerSlide[]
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

  return {
    kind: 'editor',
    coursePath,
    notesPath,
    course: doc.course,
    deck: doc.deck,
    content: notesDocumentToEditorContent(doc, coursePath),
    slides: doc.slides.map((slide) => ({
      page: slide.page,
      imageUrl: toAssetUrl(joinPath(coursePath, slide.imagePath))
    }))
  }
}

function App(): React.JSX.Element {
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' })
  const [course, setCourse] = useState('')
  const [importStatus, setImportStatus] = useState<ImportStatus>({ kind: 'idle' })
  const [currentPage, setCurrentPage] = useState(1)

  const editorRef = useRef<Editor | null>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const deckInfoRef = useRef<{ notesPath: string; course: string; deck: string } | null>(null)

  useEffect(() => {
    async function init(): Promise<void> {
      const root = await window.api.getLibraryRoot()
      if (!root) {
        setScreen({ kind: 'choose-library' })
        return
      }

      const last = await window.api.getLastOpenedDeck()
      if (last) {
        try {
          const editorScreen = await loadDeck(last.coursePath, last.notesPath)
          deckInfoRef.current = {
            notesPath: last.notesPath,
            course: editorScreen.course,
            deck: editorScreen.deck
          }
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

  const saveNow = useCallback(async (): Promise<void> => {
    const editor = editorRef.current
    const info = deckInfoRef.current
    if (!editor || !info) return

    const doc = editorContentToNotesDocument(editor, info.course, info.deck)
    await window.api.writeNotesFile(info.notesPath, serializeNotesDocument(doc))
  }, [])

  const scheduleSave = useCallback((): void => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      saveNow()
    }, 1500)
  }, [saveNow])

  useEffect(() => {
    return window.api.onFlushRequest(() => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      saveNow().finally(() => window.api.notifyFlushed())
    })
  }, [saveNow])

  async function chooseLibraryRoot(): Promise<void> {
    const root = await window.api.chooseLibraryRoot()
    if (root) setScreen({ kind: 'import', libraryRoot: root })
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
        slides
      })

      const editorScreen = await loadDeck(result.coursePath, result.notesPath)
      deckInfoRef.current = {
        notesPath: result.notesPath,
        course: editorScreen.course,
        deck: editorScreen.deck
      }
      setCurrentPage(editorScreen.slides[0]?.page ?? 1)
      setImportStatus({ kind: 'idle' })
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
        <button onClick={startImport} disabled={course.trim().length === 0}>
          Import PDF deck
        </button>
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
      <SlideViewer
        slides={screen.slides}
        currentPage={currentPage}
        onNavigate={handleNavigate}
        onSnip={handleSnip}
      />
      <NotesEditor
        initialContent={screen.content}
        onReady={(editor) => {
          editorRef.current = editor
        }}
        onChange={scheduleSave}
      />
    </div>
  )
}

export default App
