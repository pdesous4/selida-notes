import { useEffect, useRef, useState } from 'react'
import { NotebookPen, Plus, Search, Star } from 'lucide-react'
import type { DeckSummary } from '../../../shared/deck'
import type { SearchResult } from '../../../shared/search'
import { CourseDeckList } from './CourseDeckList'
import { SearchResults } from './SearchResults'
import { useCourseBrowser } from '../hooks/use-course-browser'
import { RenamePrompt } from './RenamePrompt'
import { ConfirmDeletePrompt } from './ConfirmDeletePrompt'
import { ThemeToggle } from './ThemeToggle'
import { ZoomIndicator } from './ZoomIndicator'
import { UpdateNotice } from './UpdateNotice'
import { joinPath, baseName } from '../lib/join-path'

const SEARCH_DEBOUNCE_MS = 250

interface HomeScreenProps {
  libraryRoot: string
  // The deck you were on before coming Home, if any - highlighted in the
  // list (via CourseDeckList's aria-current) purely so it's easy to spot
  // your way back in, not because Home tracks "the current deck" itself.
  lastCourse: string
  lastDeck: string
  onOpenDeck: (coursePath: string, notesPath: string, page?: number) => void
  // No argument: the general "Import a new deck..." flow, course name typed
  // from scratch. With one: a specific course's "Add deck" action, which
  // pre-fills and locks that course name on the import screen.
  onImportNewDeck: (courseName?: string) => void
  onExportCourse: (coursePath: string) => void
  // A course folder opens in Explorer; a deck's notes file is shown
  // selected in its folder.
  onShowInExplorer: (path: string) => void
  onOpenLibraryReview: () => void
}

type Modal =
  | { kind: 'renameCourse'; courseName: string; coursePath: string }
  | { kind: 'deleteCourse'; courseName: string; coursePath: string }
  | { kind: 'renameDeck'; deck: DeckSummary }
  | { kind: 'deleteDeck'; deck: DeckSummary }
  | null

export function HomeScreen({
  libraryRoot,
  lastCourse,
  lastDeck,
  onOpenDeck,
  onImportNewDeck,
  onExportCourse,
  onShowInExplorer,
  onOpenLibraryReview
}: HomeScreenProps): React.JSX.Element {
  const {
    courses,
    decksByCourse,
    expandedCourse,
    reload,
    toggleCourse,
    expandCourse,
    refreshCourses,
    refreshDecks
  } = useCourseBrowser(libraryRoot)
  const [modal, setModal] = useState<Modal>(null)
  const [modalError, setModalError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  // null (not searching) vs [] (searched, no matches) are genuinely
  // different states - the empty-array case still needs to render
  // "No matches." instead of the course browser.
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null)
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // reload is stable per libraryRoot (see useCourseBrowser), so this only
  // re-fetches when the library root actually changes, not on every render.
  useEffect(() => {
    reload()
  }, [reload])

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
    }
  }, [])

  function handleQueryChange(value: string): void {
    setQuery(value)
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current)

    const trimmed = value.trim()
    if (trimmed.length === 0) {
      setSearchResults(null)
      return
    }

    searchTimerRef.current = setTimeout(async () => {
      setSearchResults(await window.api.search(libraryRoot, trimmed))
    }, SEARCH_DEBOUNCE_MS)
  }

  function openModal(next: Modal): void {
    setModalError(null)
    setModal(next)
  }

  function closeModal(): void {
    setModal(null)
    setModalError(null)
  }

  // submitRename and confirmDelete both refresh only what changed
  // (refreshCourses/refreshDecks) rather than the whole browser (reload,
  // used just for the initial fetch) - a full reload also resets
  // expandedCourse, which would collapse the course you were just looking
  // at right out from under you after a rename or delete.
  async function submitRename(newName: string): Promise<void> {
    if (!modal) return
    try {
      if (modal.kind === 'renameCourse') {
        const newCoursePath = await window.api.renameCourse(modal.coursePath, newName)
        await refreshCourses()
        if (expandedCourse === modal.courseName) await expandCourse(baseName(newCoursePath))
      } else if (modal.kind === 'renameDeck') {
        await window.api.renameDeck(modal.deck.notesPath, newName)
        await refreshDecks(baseName(modal.deck.coursePath))
      }
      closeModal()
    } catch (error) {
      setModalError(error instanceof Error ? error.message : String(error))
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!modal) return
    try {
      if (modal.kind === 'deleteCourse') {
        await window.api.deleteCourse(modal.coursePath)
        await refreshCourses()
      } else if (modal.kind === 'deleteDeck') {
        await window.api.deleteDeck(modal.deck.notesPath)
        await refreshDecks(baseName(modal.deck.coursePath))
      }
      closeModal()
    } catch (error) {
      setModalError(error instanceof Error ? error.message : String(error))
    }
  }

  return (
    <div className="home-screen">
      <header className="home-header">
        <span className="home-logo" aria-hidden="true">
          <NotebookPen size={20} />
        </span>
        <div className="home-header-text">
          <h1>Selida Notes</h1>
          <p className="home-tagline">Your lecture notes, slide by slide.</p>
        </div>
        <ZoomIndicator />
        <ThemeToggle />
      </header>
      <UpdateNotice />
      <div className="home-search">
        <Search size={16} className="home-search-icon" aria-hidden="true" />
        <input
          type="search"
          className="home-search-input"
          placeholder="Search your notes..."
          value={query}
          onChange={(event) => handleQueryChange(event.target.value)}
        />
      </div>
      {searchResults !== null ? (
        <SearchResults
          results={searchResults}
          onOpenResult={(result) => onOpenDeck(result.coursePath, result.notesPath, result.page)}
        />
      ) : (
        <>
          <div className="home-actions">
            <button className="course-deck-list-import" onClick={() => onImportNewDeck()}>
              <Plus size={16} aria-hidden="true" />
              Import a new deck...
            </button>
            <button className="library-review-trigger" onClick={onOpenLibraryReview}>
              <Star size={16} aria-hidden="true" />
              Review starred slides
            </button>
          </div>
          <h2 className="home-section-label">Courses</h2>
          <CourseDeckList
            courses={courses}
            decksByCourse={decksByCourse}
            expandedCourse={expandedCourse}
            currentCourse={lastCourse}
            currentDeck={lastDeck}
            onToggleCourse={toggleCourse}
            onOpenDeck={onOpenDeck}
            onAddDeck={(courseName) => onImportNewDeck(courseName)}
            onExportCourse={(courseName) => onExportCourse(joinPath(libraryRoot, courseName))}
            onShowCourseInExplorer={(courseName) =>
              onShowInExplorer(joinPath(libraryRoot, courseName))
            }
            onShowDeckInExplorer={(deck) => onShowInExplorer(deck.notesPath)}
            onRenameCourse={(courseName) =>
              openModal({
                kind: 'renameCourse',
                courseName,
                coursePath: joinPath(libraryRoot, courseName)
              })
            }
            onDeleteCourse={(courseName) =>
              openModal({
                kind: 'deleteCourse',
                courseName,
                coursePath: joinPath(libraryRoot, courseName)
              })
            }
            onRenameDeck={(deck) => openModal({ kind: 'renameDeck', deck })}
            onDeleteDeck={(deck) => openModal({ kind: 'deleteDeck', deck })}
          />
        </>
      )}
      {modal?.kind === 'renameCourse' && (
        <RenamePrompt
          title="Rename course"
          initialValue={modal.courseName}
          error={modalError}
          onCancel={closeModal}
          onSubmit={submitRename}
        />
      )}
      {modal?.kind === 'renameDeck' && (
        <RenamePrompt
          title="Rename deck"
          initialValue={modal.deck.deckName}
          error={modalError}
          onCancel={closeModal}
          onSubmit={submitRename}
        />
      )}
      {modal?.kind === 'deleteCourse' && (
        <ConfirmDeletePrompt
          title="Delete course"
          message={`Delete "${modal.courseName}" and every deck in it? This moves it to the Recycle Bin.`}
          error={modalError}
          onCancel={closeModal}
          onConfirm={confirmDelete}
        />
      )}
      {modal?.kind === 'deleteDeck' && (
        <ConfirmDeletePrompt
          title="Delete deck"
          message={`Delete "${modal.deck.deckName}" and its slide images? This moves it to the Recycle Bin.`}
          error={modalError}
          onCancel={closeModal}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  )
}
