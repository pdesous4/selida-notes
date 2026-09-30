import { useEffect, useState } from 'react'
import type { DeckSummary } from '../../shared/deck'
import { CourseDeckList } from './CourseDeckList'
import { useCourseBrowser } from './use-course-browser'
import { RenamePrompt } from './RenamePrompt'
import { ConfirmDeletePrompt } from './ConfirmDeletePrompt'
import { joinPath, baseName } from './join-path'

interface HomeScreenProps {
  libraryRoot: string
  // The deck you were on before coming Home, if any - highlighted in the
  // list (via CourseDeckList's aria-current) purely so it's easy to spot
  // your way back in, not because Home tracks "the current deck" itself.
  lastCourse: string
  lastDeck: string
  onOpenDeck: (coursePath: string, notesPath: string) => void
  onImportNewDeck: () => void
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
  onImportNewDeck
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

  // reload is stable per libraryRoot (see useCourseBrowser), so this only
  // re-fetches when the library root actually changes, not on every render.
  useEffect(() => {
    reload()
  }, [reload])

  function closeModal(): void {
    setModal(null)
    setModalError(null)
  }

  // Refreshes only what changed rather than the whole browser (reload, used
  // just for the initial fetch) - a full reload also resets expandedCourse,
  // which would collapse the course you were just looking at right out
  // from under you after a rename or delete.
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
      <h1>Selida Notes</h1>
      <button className="course-deck-list-import" onClick={onImportNewDeck}>
        Import a new deck...
      </button>
      <CourseDeckList
        courses={courses}
        decksByCourse={decksByCourse}
        expandedCourse={expandedCourse}
        currentCourse={lastCourse}
        currentDeck={lastDeck}
        onToggleCourse={toggleCourse}
        onOpenDeck={onOpenDeck}
        onRenameCourse={(courseName) => {
          setModalError(null)
          setModal({
            kind: 'renameCourse',
            courseName,
            coursePath: joinPath(libraryRoot, courseName)
          })
        }}
        onDeleteCourse={(courseName) => {
          setModalError(null)
          setModal({
            kind: 'deleteCourse',
            courseName,
            coursePath: joinPath(libraryRoot, courseName)
          })
        }}
        onRenameDeck={(deck) => {
          setModalError(null)
          setModal({ kind: 'renameDeck', deck })
        }}
        onDeleteDeck={(deck) => {
          setModalError(null)
          setModal({ kind: 'deleteDeck', deck })
        }}
      />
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
