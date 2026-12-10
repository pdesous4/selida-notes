import { useCallback, useEffect, useRef, useState } from 'react'
import type { Editor, JSONContent } from '@tiptap/core'
import { renderPdfSlides } from './lib/pdf-import'
import { NotesEditor } from './components/NotesEditor'
import { SlideViewer, type ViewerSlide } from './components/SlideViewer'
import { slideImageToPng } from './lib/slide-image-png'
import {
  Download,
  FileText,
  FileUp,
  FolderOpen,
  GalleryVertical,
  House,
  PenLine,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Star
} from 'lucide-react'
import { HotkeysGuide } from './components/HotkeysGuide'
import { ThemeToggle } from './components/ThemeToggle'
import { ZoomIndicator } from './components/ZoomIndicator'
import { HomeScreen } from './components/HomeScreen'
import { ReviewMode } from './components/ReviewMode'
import { SlideOutline } from './components/SlideOutline'
import { LibraryReviewMode } from './components/LibraryReviewMode'
import { RecoveryPrompt } from './components/RecoveryPrompt'
import { UpdateDeckConfirm } from './components/UpdateDeckConfirm'
import { Toast } from './components/Toast'
import { ScreenCard } from './components/ScreenCard'
import { useDeckFileDrop } from './hooks/use-deck-file-drop'
import {
  goToSlideSection,
  ensureSlideSectionEndsWithParagraph,
  toggleBookmark,
  listBookmarkedPages,
  currentSlideSectionPage
} from './tiptap/navigate'
import { prepareNoteImage } from './lib/prepare-note-image'
import { noteImageFileName } from '../../shared/note-image-file'
import { notesDocumentToEditorContent, editorContentToNotesDocument } from './lib/notes-doc-bridge'
import { joinPath, withoutExtension, baseName } from './lib/join-path'
import { toAssetUrl } from '../../shared/asset-url'
import { slideAssetFileName } from '../../shared/slide-asset-path'
import type { LibraryBookmark } from '../../shared/review'
import type { ExtractedSlide } from '../../shared/import-types'
import { isPresentationFile, pdfFileNameFor } from '../../shared/presentation-file'
import {
  resolveKeybindings,
  matchesBinding,
  type ResolvedKeybindings
} from '../../shared/keybindings'
import {
  parseNotesDocument,
  serializeNotesDocument,
  sanitizeFileNamePart,
  planDeckUpdate,
  repairBrokenSnips,
  type CaptureMode
} from '../../notes-format'
import type { NoteImageAttrs } from './tiptap/note-image'

const SLIDE_VIEWER_WIDTH_STORAGE_KEY = 'selida-slide-viewer-width-percent'
const DEFAULT_SLIDE_VIEWER_WIDTH_PERCENT = 45
const MIN_SLIDE_VIEWER_WIDTH_PERCENT = 20
const MAX_SLIDE_VIEWER_WIDTH_PERCENT = 75

function clampSlideViewerWidth(percent: number): number {
  return Math.min(MAX_SLIDE_VIEWER_WIDTH_PERCENT, Math.max(MIN_SLIDE_VIEWER_WIDTH_PERCENT, percent))
}

function loadSlideViewerWidth(): number {
  try {
    const saved = Number(localStorage.getItem(SLIDE_VIEWER_WIDTH_STORAGE_KEY))
    return Number.isFinite(saved) && saved > 0
      ? clampSlideViewerWidth(saved)
      : DEFAULT_SLIDE_VIEWER_WIDTH_PERCENT
  } catch {
    // Private browsing / storage disabled - just use the default split.
    return DEFAULT_SLIDE_VIEWER_WIDTH_PERCENT
  }
}

// Where to land when a deck opens: the remembered or requested slide if the
// deck still has it (an Update deck can remove slides), otherwise the first.
function startPageFor(slides: ViewerSlide[], wanted: number | null | undefined): number {
  if (wanted != null && slides.some((slide) => slide.page === wanted)) return wanted
  return slides[0]?.page ?? 1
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
  // Set when a recovery snapshot exists for this deck - the signal that
  // the last session ended before a real save ever caught up to it (an
  // ordinary close always clears it - see saveNow below).
  recoveryMarkdown: string | null
  // How many snip lines broken by an old save bug were repaired while
  // loading (see repairSnips below), so the caller can say so.
  repairedSnips: number
  // Unique per call to loadDeck, including two calls for the same
  // notesPath (reopening a deck whose content changed on disk without the
  // student ever navigating away - see handleConfirmUpdate). NotesEditor
  // is keyed on this alongside notesPath so that case still forces a real
  // remount; keying on notesPath alone wouldn't, since TipTap only reads
  // initialContent once per mount and would otherwise keep showing
  // whatever was open before the reload.
  loadId: number
}

interface DeckInfo {
  coursePath: string
  notesPath: string
  course: string
  deck: string
  mode: CaptureMode
}

function deckInfoFrom(screen: EditorScreen): DeckInfo {
  return {
    coursePath: screen.coursePath,
    notesPath: screen.notesPath,
    course: screen.course,
    deck: screen.deck,
    mode: screen.mode
  }
}

type Screen =
  | { kind: 'loading' }
  | { kind: 'choose-library' }
  | { kind: 'home'; libraryRoot: string }
  | { kind: 'import'; libraryRoot: string }
  | EditorScreen

type ImportStatus =
  | { kind: 'idle' }
  | { kind: 'converting' }
  | { kind: 'rendering'; page: number; total: number }
  | { kind: 'writing' }
  | { kind: 'error'; message: string }

let nextLoadId = 0

// Notes saved before the snip save bug was fixed can hold snips reduced to
// text (notes-format/repair-snips.ts). Repairs them, and saves the repaired
// notes straight away so the fix doesn't depend on the student typing
// something. A pending recovery snapshot gets the same repair (in memory
// only), so restoring it can't bring the broken lines back.
async function repairSnips(
  coursePath: string,
  notesPath: string,
  deckBaseName: string,
  markdown: string,
  recoveryMarkdown: string | null
): Promise<{ markdown: string; recoveryMarkdown: string | null; repaired: number }> {
  const mightBeBroken = (text: string | null): boolean =>
    text !== null && text.includes('snip from slide')
  if (!mightBeBroken(markdown) && !mightBeBroken(recoveryMarkdown)) {
    return { markdown, recoveryMarkdown, repaired: 0 }
  }

  const assets = await window.api.listNoteImages(coursePath)
  const notes = repairBrokenSnips(markdown, deckBaseName, assets)
  if (notes.repaired > 0) await window.api.writeNotesFile(notesPath, notes.markdown)
  return {
    markdown: notes.markdown,
    recoveryMarkdown:
      recoveryMarkdown === null
        ? null
        : repairBrokenSnips(recoveryMarkdown, deckBaseName, assets).markdown,
    repaired: notes.repaired
  }
}

async function loadDeck(coursePath: string, notesPath: string): Promise<EditorScreen> {
  const loadId = nextLoadId++
  const original = await window.api.readNotesFile(notesPath)
  const deckBaseName = sanitizeFileNamePart(withoutExtension(parseNotesDocument(original).deck))
  const { markdown, recoveryMarkdown, repaired } = await repairSnips(
    coursePath,
    notesPath,
    deckBaseName,
    original,
    await window.api.readRecoverySnapshot(notesPath)
  )
  const doc = parseNotesDocument(markdown)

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
    })),
    recoveryMarkdown,
    repairedSnips: repaired,
    loadId
  }
}

function repairedSnipsMessage(count: number): string {
  return count === 1
    ? 'Repaired 1 snip that an older version of Selida Notes had broken.'
    : `Repaired ${count} snips that an older version of Selida Notes had broken.`
}

function App(): React.JSX.Element {
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' })
  const [course, setCourse] = useState('')
  // True when the import screen was reached via a specific course's "Add
  // deck" action (as opposed to the general "Import a new deck..." button)
  // - locks the course name field so adding a lecture to an existing course
  // can't accidentally create a near-duplicate course from a typo.
  const [courseLocked, setCourseLocked] = useState(false)
  const [mode, setMode] = useState<CaptureMode>('continuous')
  const [importStatus, setImportStatus] = useState<ImportStatus>({ kind: 'idle' })
  // A deck file dropped onto the window, waiting on the import screen in
  // place of the file dialog. Null when the file will be picked as usual.
  const [droppedDeckPath, setDroppedDeckPath] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [slidesHidden, setSlidesHidden] = useState(false)
  const [slideViewerWidth, setSlideViewerWidth] = useState(loadSlideViewerWidth)
  // null means the Review mode modal is closed; an array (possibly empty)
  // is the snapshot of bookmarked pages taken at the moment it was opened.
  const [reviewPages, setReviewPages] = useState<number[] | null>(null)
  const [outlineOpen, setOutlineOpen] = useState(false)
  // null means the library-wide review modal is closed; an array (possibly
  // empty) is the snapshot of bookmarks across every course/deck taken at
  // the moment it was opened - same null-vs-array convention as reviewPages.
  const [libraryBookmarks, setLibraryBookmarks] = useState<LibraryBookmark[] | null>(null)
  // null means no update is pending confirmation - set once a revised PDF
  // has been picked and matched against the current deck (planDeckUpdate),
  // before anything on disk actually changes.
  const [pendingUpdate, setPendingUpdate] = useState<{
    pdfPath: string
    newSlides: ExtractedSlide[]
    matchedCount: number
    newSlideCount: number
    unmatchedOldCount: number
    error: string | null
  } | null>(null)
  // Set whenever a just-loaded deck has a leftover recovery snapshot -
  // null means there's nothing to prompt about.
  const [pendingRecovery, setPendingRecovery] = useState<{
    coursePath: string
    notesPath: string
    markdown: string
  } | null>(null)
  // A failed IPC call (save, snip, open deck) that would otherwise fail
  // silently into the console - null means nothing to show.
  const [toast, setToast] = useState<string | null>(null)
  const [keybindings, setKeybindings] = useState<ResolvedKeybindings>(() => resolveKeybindings({}))
  const [keybindingsFilePath, setKeybindingsFilePath] = useState<string | null>(null)
  // Find bar (Ctrl+F): 0 while closed, bumped on every press of the
  // shortcut so a second press refocuses the bar (see NotesEditor).
  const [findRequest, setFindRequest] = useState(0)
  const [libraryRoot, setLibraryRootState] = useState<string | null>(null)
  const [hasPreviousScreen, setHasPreviousScreen] = useState(false)
  // The deck you were on right before going Home, so HomeScreen can
  // highlight it in the list - not reactive editor state, just a snapshot
  // taken at the moment you leave.
  const [lastOpenDeck, setLastOpenDeck] = useState<{ course: string; deck: string } | null>(null)

  const editorRef = useRef<Editor | null>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const recoverySnapshotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const deckInfoRef = useRef<DeckInfo | null>(null)
  const editorPanesRef = useRef<HTMLDivElement>(null)
  // Set right before opening a deck to a specific slide (a search result),
  // and consumed in NotesEditor's onReady below - the editor for that deck
  // doesn't exist yet at the point handleOpenDeck runs (it mounts fresh,
  // keyed on notesPath), so the jump has to wait until it does.
  const pendingJumpPageRef = useRef<number | null>(null)
  // Mirrors slideViewerWidth so the pointerup handler (which only fires
  // once, at the end of a drag) can persist the final value without
  // needing to be re-created on every intermediate update during the drag.
  const slideViewerWidthRef = useRef(slideViewerWidth)
  useEffect(() => {
    slideViewerWidthRef.current = slideViewerWidth
  }, [slideViewerWidth])
  // Mirrors currentPage so flushNow (not recreated on every page change -
  // see its own comment) can persist the page you're actually on right now,
  // without needing currentPage as a dependency.
  const currentPageRef = useRef(currentPage)
  useEffect(() => {
    currentPageRef.current = currentPage
  }, [currentPage])
  // Set right before leaving an open deck or the Home screen to show the
  // import screen, so Cancel can put the student back where they were
  // without re-reading anything from disk (already-typed notes are only
  // ever in memory until the next autosave/flush).
  const previousScreenRef = useRef<Screen | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showToast = useCallback((message: string): void => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(message)
    toastTimerRef.current = setTimeout(() => setToast(null), 6000)
  }, [])

  // Dropping a PDF or PowerPoint file anywhere on the window opens the
  // import screen with it already chosen. Only once there's a library to
  // import into, and never while an import is already running.
  const importRunning =
    importStatus.kind === 'converting' ||
    importStatus.kind === 'rendering' ||
    importStatus.kind === 'writing'
  const canDropDeck =
    (screen.kind === 'home' || screen.kind === 'import' || screen.kind === 'editor') &&
    !importRunning
  const deckDragActive = useDeckFileDrop({
    onDeckDropped: canDropDeck ? handleDeckFileDropped : null,
    onError: showToast
  })
  const deckDropOverlay = deckDragActive && (
    <div className="deck-drop-overlay" aria-hidden="true">
      <div className="deck-drop-overlay-card">
        <FileUp size={28} />
        Drop to import this slide deck
      </div>
    </div>
  )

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
          const resolvedPage = startPageFor(editorScreen.slides, last.page)
          pendingJumpPageRef.current = resolvedPage
          setCurrentPage(resolvedPage)
          if (editorScreen.recoveryMarkdown !== null) {
            setPendingRecovery({
              coursePath: editorScreen.coursePath,
              notesPath: editorScreen.notesPath,
              markdown: editorScreen.recoveryMarkdown
            })
          }
          setScreen(editorScreen)
          if (editorScreen.repairedSnips > 0) {
            showToast(repairedSnipsMessage(editorScreen.repairedSnips))
          }
          return
        } catch {
          // Last deck's files may have moved or been deleted - fall through to import.
        }
      }

      setScreen({ kind: 'import', libraryRoot: root })
    }

    init()
  }, [showToast])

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
    try {
      await window.api.writeNotesFile(info.notesPath, serializeNotesDocument(doc))
      // The real file is now at least as fresh as anything the recovery
      // snapshot could hold, so there's nothing left for it to recover.
      // Only cleared on a successful write above - if that failed, the
      // snapshot is still the newest copy of this deck's notes that
      // exists anywhere, and clearing it here would throw that away too.
      await window.api.clearRecoverySnapshot(info.notesPath)
    } catch (error) {
      showToast(
        `Couldn't save your notes: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }, [showToast])

  const scheduleSave = useCallback((): void => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      saveNow()
    }, 1500)
  }, [saveNow])

  // A separate, much shorter debounce than the real save above - a true
  // crash between real-save debounce ticks only loses whatever typing
  // happened in this shorter window, not the full 1.5s. Writes to its own
  // file (main/recovery.ts) rather than the real notes file, so a snapshot
  // can never race with or corrupt the file the rest of the app treats as
  // authoritative.
  const scheduleRecoverySnapshot = useCallback((): void => {
    if (recoverySnapshotTimerRef.current) clearTimeout(recoverySnapshotTimerRef.current)
    recoverySnapshotTimerRef.current = setTimeout(() => {
      const editor = editorRef.current
      const info = deckInfoRef.current
      if (!editor || !info) return
      const doc = editorContentToNotesDocument(editor, info.course, info.deck, info.mode)
      window.api.writeRecoverySnapshot(info.notesPath, serializeNotesDocument(doc))
    }, 400)
  }, [])

  // Cancels any pending debounced autosave before flushing, so a stale
  // timer can't fire later with refs that have since moved on to a
  // different deck's editor/info (see close-flush and deck-switching).
  // Also persists the page you're currently on, since every caller of this
  // is a moment you're about to leave the deck (closing, going Home,
  // switching decks, starting an import) - exactly when the remembered
  // position needs to be fresh for next time.
  const flushNow = useCallback(async (): Promise<void> => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    if (recoverySnapshotTimerRef.current) clearTimeout(recoverySnapshotTimerRef.current)
    await saveNow()

    const info = deckInfoRef.current
    if (info) {
      await window.api.setLastOpenedDeck({
        coursePath: info.coursePath,
        notesPath: info.notesPath,
        page: currentPageRef.current
      })
    }
  }, [saveNow])

  useEffect(() => {
    return window.api.onFlushRequest(() => {
      flushNow().finally(() => window.api.notifyFlushed())
    })
  }, [flushNow])

  // Shortcuts for actions that already exist as buttons elsewhere on this
  // screen (the star toggle, Hide/Show slides) plus a manual force-save -
  // separate from SlideViewer's own listener (nextSlide/prevSlide/toggleSnip)
  // since these act on state that lives here, not in the slide viewer.
  useEffect(() => {
    if (screen.kind !== 'editor') return

    function handleKeyDown(event: KeyboardEvent): void {
      if (matchesBinding(event, keybindings.toggleBookmark)) {
        event.preventDefault()
        if (editorRef.current) toggleBookmark(editorRef.current, currentPage)
      } else if (matchesBinding(event, keybindings.toggleSlidePanel)) {
        event.preventDefault()
        setSlidesHidden((value) => !value)
      } else if (matchesBinding(event, keybindings.saveNow)) {
        event.preventDefault()
        flushNow()
      } else if (matchesBinding(event, keybindings.find)) {
        event.preventDefault()
        setFindRequest((value) => value + 1)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [screen.kind, keybindings, currentPage, flushNow])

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
      const deckPath = droppedDeckPath ?? (await window.api.pickDeckFile())
      if (!deckPath) return

      // A PowerPoint deck is converted to PDF first; from here on it's
      // imported exactly like a PDF, archived under its own name as .pdf.
      let pdfPath = deckPath
      if (isPresentationFile(deckPath)) {
        setImportStatus({ kind: 'converting' })
        pdfPath = await window.api.convertToPdf(deckPath)
      }

      const pdfBytes = await window.api.readFileBytes(pdfPath)

      setImportStatus({ kind: 'rendering', page: 0, total: 0 })
      const slides = await renderPdfSlides(pdfBytes, (page, total) =>
        setImportStatus({ kind: 'rendering', page, total })
      )

      setImportStatus({ kind: 'writing' })
      const result = await window.api.importDeck({
        rootPath: libraryRoot,
        course: course.trim(),
        deckFileName: isPresentationFile(deckPath) ? pdfFileNameFor(deckPath) : baseName(deckPath),
        pdfPath,
        mode,
        slides
      })

      const editorScreen = await loadDeck(result.coursePath, result.notesPath)
      deckInfoRef.current = deckInfoFrom(editorScreen)
      setCurrentPage(editorScreen.slides[0]?.page ?? 1)
      setImportStatus({ kind: 'idle' })
      setDroppedDeckPath(null)
      previousScreenRef.current = null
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

  function handleOpenReview(): void {
    if (!editorRef.current) return
    setReviewPages(listBookmarkedPages(editorRef.current))
  }

  function handleJumpFromOutline(page: number): void {
    setOutlineOpen(false)
    handleNavigate(page)
  }

  function handleJumpFromReview(page: number): void {
    setReviewPages(null)
    handleNavigate(page)
  }

  async function handleOpenLibraryReview(libraryRoot: string): Promise<void> {
    try {
      setLibraryBookmarks(await window.api.listLibraryBookmarks(libraryRoot))
    } catch (error) {
      showToast(
        `Couldn't load starred slides: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  function handleOpenSlideFromLibraryReview(
    coursePath: string,
    notesPath: string,
    page: number
  ): void {
    setLibraryBookmarks(null)
    handleOpenDeck(coursePath, notesPath, page)
  }

  async function handleShowInExplorer(targetPath: string): Promise<void> {
    try {
      await window.api.showInExplorer(targetPath)
    } catch (error) {
      showToast(
        `Couldn't show this in Explorer: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  async function handleExportCourse(coursePath: string): Promise<void> {
    // If the currently open deck belongs to this course, flush it first so
    // the export reflects whatever's currently typed there too.
    if (screen.kind === 'editor' && screen.coursePath === coursePath) await flushNow()
    try {
      const exportPath = await window.api.exportCourse(coursePath)
      showToast(`Exported to ${exportPath}`)
    } catch (error) {
      showToast(
        `Couldn't export this course: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  async function handleExportDeck(): Promise<void> {
    if (screen.kind !== 'editor') return
    // Flush first so the export reflects whatever's currently typed, not a
    // stale on-disk copy from before the last debounce tick.
    await flushNow()
    try {
      const exportPath = await window.api.exportDeck(screen.notesPath)
      showToast(`Exported to ${exportPath}`)
    } catch (error) {
      showToast(
        `Couldn't export this deck: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  // Picks a revised PDF, renders it the same way import does, and matches
  // it against the deck as it is right now (see notes-format/
  // update-deck.ts) - purely in memory, nothing on disk changes yet. The
  // match counts go to UpdateDeckConfirm for the student to actually
  // decide on.
  async function handleUpdateDeck(): Promise<void> {
    if (screen.kind !== 'editor') return
    const editor = editorRef.current
    if (!editor) return

    const deckPath = await window.api.pickDeckFile()
    if (!deckPath) return

    let pdfPath = deckPath
    let newSlides: ExtractedSlide[]
    try {
      if (isPresentationFile(deckPath)) {
        showToast('Converting the PowerPoint file to PDF...')
        pdfPath = await window.api.convertToPdf(deckPath)
      }
      const pdfBytes = await window.api.readFileBytes(pdfPath)
      newSlides = await renderPdfSlides(pdfBytes)
    } catch (error) {
      showToast(
        `Couldn't read the revised deck: ${error instanceof Error ? error.message : String(error)}`
      )
      return
    }

    // The plan needs the deck exactly as it stands right now, including
    // anything typed since the last autosave tick.
    await flushNow()
    const currentDoc = editorContentToNotesDocument(editor, screen.course, screen.deck, screen.mode)
    const plan = planDeckUpdate(
      currentDoc,
      newSlides.map((slide) => ({ page: slide.page, extractedText: slide.extractedText }))
    )

    setPendingUpdate({
      pdfPath,
      newSlides,
      matchedCount: plan.slides.filter((slide) => slide.matched).length,
      newSlideCount: plan.slides.filter((slide) => !slide.matched).length,
      unmatchedOldCount: plan.unmatchedOldNotes.length,
      error: null
    })
  }

  function handleCancelUpdate(): void {
    setPendingUpdate(null)
  }

  async function handleConfirmUpdate(): Promise<void> {
    if (!pendingUpdate || screen.kind !== 'editor') return
    try {
      const result = await window.api.applyDeckUpdate(
        screen.notesPath,
        pendingUpdate.pdfPath,
        pendingUpdate.newSlides
      )
      setPendingUpdate(null)
      showToast(
        `Updated: ${result.matchedCount} slide(s) matched, ${result.newSlideCount} new` +
          (result.unmatchedOldCount > 0
            ? `, ${result.unmatchedOldCount} old slide(s)' notes kept in a new section`
            : '')
      )
      // handleOpenDeck flushes whatever's currently open before switching -
      // normally what you want, but here the live editor still holds the
      // pre-update content and "the deck we're switching to" is the exact
      // same notesPath applyDeckUpdate just wrote, so that flush would
      // immediately overwrite the update with stale content. Clearing the
      // ref first makes that flush a no-op (saveNow bails without a live
      // info/editor pair); a fresh one is set as soon as the reload mounts.
      deckInfoRef.current = null
      await handleOpenDeck(result.coursePath, result.notesPath)
    } catch (error) {
      setPendingUpdate({
        ...pendingUpdate,
        error: error instanceof Error ? error.message : String(error)
      })
    }
  }

  function handleDiscardRecovery(): void {
    if (!pendingRecovery) return
    window.api.clearRecoverySnapshot(pendingRecovery.notesPath)
    setPendingRecovery(null)
  }

  async function handleRestoreRecovery(): Promise<void> {
    if (!pendingRecovery) return
    const editor = editorRef.current
    if (!editor) return

    const doc = parseNotesDocument(pendingRecovery.markdown)
    // setContent resets the selection to wherever the fresh doc happens to
    // put it (the end, in practice) - without restoring it back to the
    // page you were already on, flushNow below would persist that instead
    // as your "current page" and the next launch would land on the last
    // slide rather than where you actually were.
    const pageBeforeRestore = currentPageRef.current
    editor.commands.setContent(notesDocumentToEditorContent(doc, pendingRecovery.coursePath))
    goToSlideSection(editor, pageBeforeRestore)
    setPendingRecovery(null)
    // Immediately persists the restored content as the real file (and
    // clears the now-redundant recovery snapshot, via saveNow) rather than
    // leaving it to the debounce - a second crash right after restoring
    // shouldn't be able to lose it again.
    await flushNow()
  }

  // Pointer capture (rather than window-level listeners) keeps move/up
  // events targeting the resizer even when a fast drag briefly leaves its
  // thin hit area.
  function handlePaneResizerPointerDown(event: React.PointerEvent<HTMLDivElement>): void {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePaneResizerPointerMove(event: React.PointerEvent<HTMLDivElement>): void {
    const container = editorPanesRef.current
    if (!container || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const rect = container.getBoundingClientRect()
    const percent = ((event.clientX - rect.left) / rect.width) * 100
    setSlideViewerWidth(clampSlideViewerWidth(percent))
  }

  function handlePaneResizerPointerUp(event: React.PointerEvent<HTMLDivElement>): void {
    event.currentTarget.releasePointerCapture(event.pointerId)
    try {
      localStorage.setItem(SLIDE_VIEWER_WIDTH_STORAGE_KEY, String(slideViewerWidthRef.current))
    } catch {
      // Private browsing / storage disabled - the split just won't persist.
    }
  }

  // A pointer-only "separator" has nothing a keyboard user can do with it
  // at all - ARIA's separator pattern expects Left/Right (for a vertical
  // one) to nudge it when it's focusable, same role the drag already
  // plays for a mouse.
  function handlePaneResizerKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
    const STEP = 2
    let next: number | null = null
    if (event.key === 'ArrowLeft') next = slideViewerWidth - STEP
    else if (event.key === 'ArrowRight') next = slideViewerWidth + STEP
    if (next === null) return

    event.preventDefault()
    const clamped = clampSlideViewerWidth(next)
    setSlideViewerWidth(clamped)
    try {
      localStorage.setItem(SLIDE_VIEWER_WIDTH_STORAGE_KEY, String(clamped))
    } catch {
      // Private browsing / storage disabled - the split just won't persist.
    }
  }

  // The reverse direction: as the student's cursor moves between sections
  // (typing, clicking, arrow keys), the slide viewer follows along. Doesn't
  // touch the editor itself, so it can't fight with goToSlideSection.
  function handleCursorSlideChange(page: number): void {
    setCurrentPage(page)
  }

  // "Add full slide" is just a snip of the whole slide: same file name,
  // same alt text, same place in the notes.
  async function handleAddFullSlide(): Promise<void> {
    if (screen.kind !== 'editor') return
    const page = currentPage
    const slide = screen.slides.find((s) => s.page === page)
    if (!slide) return

    let png: Uint8Array
    try {
      png = await slideImageToPng(slide.imageUrl)
    } catch (error) {
      showToast(`Couldn't add the slide: ${error instanceof Error ? error.message : String(error)}`)
      return
    }
    await handleSnip(png, page)
  }

  // Saves a snip (part of a slide, or all of it) into the course's assets
  // folder and inserts it at the end of that slide's notes.
  async function handleSnip(png: Uint8Array, page: number = currentPage): Promise<void> {
    if (screen.kind !== 'editor') return
    const editor = editorRef.current
    if (!editor) return

    const deckBaseName = sanitizeFileNamePart(withoutExtension(screen.deck))
    const fileName = noteImageFileName(deckBaseName, 'snip', page, String(Date.now()), 'png')

    let relativePath: string
    try {
      relativePath = await window.api.saveNoteImage(screen.coursePath, fileName, png)
    } catch (error) {
      showToast(
        `Couldn't save the snipped image: ${error instanceof Error ? error.message : String(error)}`
      )
      return
    }

    goToSlideSection(editor, page)
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'noteImage',
        attrs: {
          path: relativePath,
          alt: `snip from slide ${page}`,
          url: toAssetUrl(joinPath(screen.coursePath, relativePath))
        } satisfies NoteImageAttrs
      })
      .run()
    // Without this, a second image on the same slide can't find a valid
    // cursor position to land on (see ensureSlideSectionEndsWithParagraph).
    ensureSlideSectionEndsWithParagraph(editor, page)
  }

  // Images pasted or dropped into the notes (tiptap/image-input.ts has
  // already put the cursor where they go). Saved like a snip - into the
  // course's assets folder, embedded as an `![alt](path)` line - but
  // scaled down first if very wide (see prepareNoteImage).
  async function handleInsertImages(files: File[]): Promise<void> {
    if (screen.kind !== 'editor') return
    const editor = editorRef.current
    if (!editor) return

    const { coursePath } = screen
    const deckBaseName = sanitizeFileNamePart(withoutExtension(screen.deck))
    const stamp = Date.now()

    for (const [index, file] of files.entries()) {
      const page = currentSlideSectionPage(editor) ?? currentPage
      let relativePath: string
      try {
        const prepared = await prepareNoteImage(file)
        if (prepared === null) continue
        // Several files dropped at once share a timestamp, so number them.
        const suffix = files.length > 1 ? `${stamp}-${index + 1}` : String(stamp)
        const fileName = noteImageFileName(deckBaseName, 'image', page, suffix, prepared.extension)
        relativePath = await window.api.saveNoteImage(coursePath, fileName, prepared.bytes)
      } catch (error) {
        showToast(
          `Couldn't add the image: ${error instanceof Error ? error.message : String(error)}`
        )
        return
      }

      editor
        .chain()
        .focus()
        .insertContent({
          type: 'noteImage',
          attrs: {
            path: relativePath,
            alt: `image on slide ${page}`,
            url: toAssetUrl(joinPath(coursePath, relativePath))
          } satisfies NoteImageAttrs
        })
        .run()
      ensureSlideSectionEndsWithParagraph(editor, page)
    }
  }

  async function handleOpenDeck(
    coursePath: string,
    notesPath: string,
    targetPage?: number
  ): Promise<void> {
    if (screen.kind === 'editor') await flushNow()

    let editorScreen: EditorScreen
    try {
      editorScreen = await loadDeck(coursePath, notesPath)
    } catch (error) {
      showToast(
        `Couldn't open that deck: ${error instanceof Error ? error.message : String(error)}`
      )
      return
    }
    // The new NotesEditor doesn't mount (and reassign editorRef itself)
    // until this render commits, which can be a while for a deck this size
    // - a flush that lands in between (the 1.5s autosave tick, or the
    // flush-before-close the main process asks for on quit) must not pair
    // this fresh notesPath with the *old* editor's still-live content, or
    // it serializes the deck being left behind right over the one being
    // opened. Clearing editorRef here makes saveNow's guard skip that
    // flush entirely until the new editor claims the ref for real.
    editorRef.current = null
    deckInfoRef.current = deckInfoFrom(editorScreen)

    // No explicit target (a search result, say) - fall back to wherever you
    // left off in this particular deck last time, not always slide 1. Each
    // deck remembers its own slide (main/deck-pages.ts), so bouncing between
    // lectures resumes every one of them, not only the last one you had open.
    const resolvedPage = startPageFor(
      editorScreen.slides,
      targetPage ?? (await window.api.getDeckPage(notesPath))
    )

    await window.api.setLastOpenedDeck({ coursePath, notesPath, page: resolvedPage })
    pendingJumpPageRef.current = resolvedPage
    setCurrentPage(resolvedPage)
    setPendingRecovery(
      editorScreen.recoveryMarkdown !== null
        ? { coursePath, notesPath, markdown: editorScreen.recoveryMarkdown }
        : null
    )
    previousScreenRef.current = null
    setHasPreviousScreen(false)
    setScreen(editorScreen)
    if (editorScreen.repairedSnips > 0) {
      showToast(repairedSnipsMessage(editorScreen.repairedSnips))
    }
  }

  async function handleGoHome(): Promise<void> {
    if (!libraryRoot) return
    if (screen.kind === 'editor') {
      await flushNow()
      // The deck's display name, derived from its .md filename the same
      // way listDecks does on the main-process side (see library-writer.ts).
      setLastOpenDeck({ course: screen.course, deck: withoutExtension(baseName(screen.notesPath)) })
    }
    setScreen({ kind: 'home', libraryRoot })
  }

  async function handleShowImport(presetCourse?: string): Promise<void> {
    if (!libraryRoot) return
    if (screen.kind === 'editor') await flushNow()
    if (screen.kind === 'editor' || screen.kind === 'home') {
      previousScreenRef.current = screen
      setHasPreviousScreen(true)
    }
    setCourse(presetCourse ?? '')
    setCourseLocked(presetCourse !== undefined)
    setImportStatus({ kind: 'idle' })
    setDroppedDeckPath(null)
    setScreen({ kind: 'import', libraryRoot })
  }

  // A deck dropped onto the window: the import screen, with the file
  // already chosen and the course you're in filled in (still editable, so
  // it can go into another course). Already on the import screen, it just
  // replaces the chosen file and keeps what's been typed.
  async function handleDeckFileDropped(deckPath: string): Promise<void> {
    if (screen.kind === 'import') {
      setDroppedDeckPath(deckPath)
      return
    }
    const currentCourse = screen.kind === 'editor' ? screen.course : ''
    await handleShowImport()
    setCourse(currentCourse)
    setDroppedDeckPath(deckPath)
  }

  function handleCancelImport(): void {
    setDroppedDeckPath(null)
    const previous = previousScreenRef.current
    if (!previous) return
    if (previous.kind === 'editor') deckInfoRef.current = deckInfoFrom(previous)
    previousScreenRef.current = null
    setHasPreviousScreen(false)
    setScreen(previous)
  }

  if (screen.kind === 'loading') {
    return (
      <ScreenCard title="Selida Notes">
        <p className="screen-card-text">Loading...</p>
      </ScreenCard>
    )
  }

  if (screen.kind === 'choose-library') {
    return (
      <ScreenCard title="Selida Notes" tagline="Your lecture notes, slide by slide.">
        <p className="screen-card-text">
          Choose a folder where your courses and notes will be stored.
        </p>
        <div className="screen-card-actions">
          <button className="button-primary" onClick={chooseLibraryRoot}>
            <FolderOpen size={16} aria-hidden="true" />
            Choose library folder
          </button>
        </div>
      </ScreenCard>
    )
  }

  if (screen.kind === 'home') {
    return (
      <>
        <HomeScreen
          libraryRoot={screen.libraryRoot}
          lastCourse={lastOpenDeck?.course ?? ''}
          lastDeck={lastOpenDeck?.deck ?? ''}
          onOpenDeck={handleOpenDeck}
          onImportNewDeck={handleShowImport}
          onExportCourse={handleExportCourse}
          onShowInExplorer={handleShowInExplorer}
          onOpenLibraryReview={() => handleOpenLibraryReview(screen.libraryRoot)}
        />
        {libraryBookmarks !== null && (
          <LibraryReviewMode
            bookmarks={libraryBookmarks}
            onClose={() => setLibraryBookmarks(null)}
            onOpenSlide={handleOpenSlideFromLibraryReview}
          />
        )}
        {toast && <Toast message={toast} onDismiss={() => setToast(null)} />}
        {deckDropOverlay}
      </>
    )
  }

  if (screen.kind === 'import') {
    return (
      <ScreenCard title="Import a slide deck" tagline="A PDF or PowerPoint file from your course.">
        {deckDropOverlay}
        {toast && <Toast message={toast} onDismiss={() => setToast(null)} />}
        {droppedDeckPath && (
          // A deck dropped onto the window: Import uses this file instead of
          // asking for one. Clearing it goes back to the file dialog.
          <div className="dropped-deck">
            <span className="field-label">Slide deck</span>
            <div className="dropped-deck-row">
              <FileText size={18} className="dropped-deck-icon" aria-hidden="true" />
              <span className="dropped-deck-name">{baseName(droppedDeckPath)}</span>
              <button
                type="button"
                className="dropped-deck-clear"
                onClick={() => setDroppedDeckPath(null)}
              >
                Choose another file
              </button>
            </div>
          </div>
        )}
        <label className="field-label" htmlFor="import-course">
          Course
        </label>
        <input
          id="import-course"
          type="text"
          className="text-input"
          placeholder="Course name (e.g. CS101)"
          value={course}
          onChange={(e) => setCourse(e.target.value)}
          disabled={courseLocked}
        />
        {courseLocked && <p className="import-course-locked-hint">Adding a deck to {course}.</p>}
        <fieldset className="capture-mode-choice">
          <legend className="field-label">Notes mode</legend>
          {/* Real radio inputs inside each card, so the choice stays
              keyboard-operable and labelled; the card is just their look. */}
          <label className="capture-mode-option">
            <input
              type="radio"
              name="capture-mode"
              value="continuous"
              checked={mode === 'continuous'}
              onChange={() => setMode('continuous')}
            />
            <PenLine size={18} className="capture-mode-icon" aria-hidden="true" />
            <span className="capture-mode-title">Continuous notes</span>
            <span className="capture-mode-description">
              Starts empty; snip what you want from a slide.
            </span>
          </label>
          <label className="capture-mode-option">
            <input
              type="radio"
              name="capture-mode"
              value="slide-by-slide"
              checked={mode === 'slide-by-slide'}
              onChange={() => setMode('slide-by-slide')}
            />
            <GalleryVertical size={18} className="capture-mode-icon" aria-hidden="true" />
            <span className="capture-mode-title">Slide by slide</span>
            <span className="capture-mode-description">
              Every slide&apos;s image, ready to annotate.
            </span>
          </label>
        </fieldset>
        <div className="screen-card-actions">
          {hasPreviousScreen && <button onClick={handleCancelImport}>Cancel</button>}
          <button
            className="button-primary"
            onClick={startImport}
            disabled={course.trim().length === 0}
          >
            <FileUp size={16} aria-hidden="true" />
            Import slide deck
          </button>
        </div>
        <p className="field-hint">Library: {screen.libraryRoot}</p>
        {importStatus.kind === 'converting' && (
          <p className="import-status">Converting PowerPoint file to PDF...</p>
        )}
        {importStatus.kind === 'rendering' && (
          <div className="import-status">
            <p>
              Rendering slide {importStatus.page} of {importStatus.total || '?'}...
            </p>
            <progress
              className="import-progress"
              value={importStatus.page}
              max={importStatus.total || undefined}
            />
          </div>
        )}
        {importStatus.kind === 'writing' && <p className="import-status">Writing notes file...</p>}
        {importStatus.kind === 'error' && (
          <p role="alert" className="form-error">
            Error: {importStatus.message}
          </p>
        )}
      </ScreenCard>
    )
  }

  return (
    <div className="editor-screen">
      {/* A real row above the panes rather than buttons floating over them:
          floating, they covered the first line of notes whenever the window
          was narrower than the toolbar plus the slide panel. */}
      <div className="editor-toolbar">
        <button className="toolbar-button home-button" onClick={handleGoHome}>
          <House size={16} aria-hidden="true" />
          Home
        </button>
        <span className="toolbar-divider" aria-hidden="true" />
        <button
          className="toolbar-button slide-panel-toggle"
          onClick={() => setSlidesHidden((value) => !value)}
          aria-pressed={slidesHidden}
        >
          {slidesHidden ? (
            <PanelLeftOpen size={16} aria-hidden="true" />
          ) : (
            <PanelLeftClose size={16} aria-hidden="true" />
          )}
          {slidesHidden ? 'Show slides' : 'Hide slides'}
        </button>
        <button
          className="toolbar-button slide-outline-trigger"
          onClick={() => setOutlineOpen(true)}
        >
          <LayoutGrid size={16} aria-hidden="true" />
          Outline
        </button>
        <button className="toolbar-button review-mode-trigger" onClick={handleOpenReview}>
          <Star size={16} aria-hidden="true" />
          Review
        </button>
        <span className="toolbar-title" title={`${screen.course} / ${screen.deck}`}>
          <span className="toolbar-title-course">{screen.course}</span>
          <span className="toolbar-title-separator" aria-hidden="true">
            /
          </span>
          {screen.deck}
        </span>
        <button className="toolbar-button update-deck-trigger" onClick={handleUpdateDeck}>
          <RefreshCw size={16} aria-hidden="true" />
          Update deck
        </button>
        <button className="toolbar-button export-deck-trigger" onClick={handleExportDeck}>
          <Download size={16} aria-hidden="true" />
          Export
        </button>
        <span className="toolbar-divider" aria-hidden="true" />
        <ZoomIndicator />
        <ThemeToggle />
        <HotkeysGuide keybindings={keybindings} configFilePath={keybindingsFilePath} />
      </div>
      {reviewPages !== null && (
        <ReviewMode
          slides={screen.slides}
          bookmarkedPages={reviewPages}
          onClose={() => setReviewPages(null)}
          onJumpToSlide={handleJumpFromReview}
        />
      )}
      {outlineOpen && (
        <SlideOutline
          slides={screen.slides}
          currentPage={currentPage}
          onClose={() => setOutlineOpen(false)}
          onJumpToSlide={handleJumpFromOutline}
        />
      )}
      {pendingRecovery && pendingRecovery.notesPath === screen.notesPath && (
        <RecoveryPrompt onDiscard={handleDiscardRecovery} onRestore={handleRestoreRecovery} />
      )}
      {pendingUpdate && (
        <UpdateDeckConfirm
          totalNewSlides={pendingUpdate.matchedCount + pendingUpdate.newSlideCount}
          matchedCount={pendingUpdate.matchedCount}
          newSlideCount={pendingUpdate.newSlideCount}
          unmatchedOldCount={pendingUpdate.unmatchedOldCount}
          error={pendingUpdate.error}
          onCancel={handleCancelUpdate}
          onConfirm={handleConfirmUpdate}
        />
      )}
      {toast && <Toast message={toast} onDismiss={() => setToast(null)} />}
      {deckDropOverlay}
      <div className="editor-panes" ref={editorPanesRef}>
        <SlideViewer
          slides={screen.slides}
          currentPage={currentPage}
          keybindings={keybindings}
          hidden={slidesHidden}
          width={slideViewerWidth}
          onNavigate={handleNavigate}
          onSnip={handleSnip}
          onAddFullSlide={handleAddFullSlide}
        />
        {!slidesHidden && (
          <div
            className="pane-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize slides and notes"
            aria-valuenow={Math.round(slideViewerWidth)}
            aria-valuemin={MIN_SLIDE_VIEWER_WIDTH_PERCENT}
            aria-valuemax={MAX_SLIDE_VIEWER_WIDTH_PERCENT}
            tabIndex={0}
            onPointerDown={handlePaneResizerPointerDown}
            onPointerMove={handlePaneResizerPointerMove}
            onPointerUp={handlePaneResizerPointerUp}
            onKeyDown={handlePaneResizerKeyDown}
          />
        )}
        <NotesEditor
          // Switching decks without an intervening screen change (Home's
          // open-a-different-deck path) would otherwise leave this mounted
          // across the switch - TipTap's useEditor only
          // honors `initialContent` at mount, so the editor would silently
          // keep showing the previous deck's content. Keying on notesPath
          // forces a real remount whenever the open deck changes, and on
          // loadId too so reopening the *same* notesPath after its content
          // changed on disk out from under the live editor (a revised-deck
          // update, see handleConfirmUpdate) also gets a real remount rather
          // than silently keeping the stale document.
          key={`${screen.notesPath}:${screen.loadId}`}
          initialContent={screen.content}
          onReady={(editor) => {
            editorRef.current = editor
            if (pendingJumpPageRef.current !== null) {
              goToSlideSection(editor, pendingJumpPageRef.current)
              pendingJumpPageRef.current = null
            }
          }}
          onChange={() => {
            scheduleSave()
            scheduleRecoverySnapshot()
          }}
          onCursorSlideChange={handleCursorSlideChange}
          onInsertImages={handleInsertImages}
          findRequest={findRequest}
          onCloseFind={() => setFindRequest(0)}
        />
      </div>
    </div>
  )
}

export default App
