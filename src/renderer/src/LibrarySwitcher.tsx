import { useState } from 'react'
import type { DeckSummary } from '../../shared/deck'
import { joinPath } from './join-path'

interface LibrarySwitcherProps {
  libraryRoot: string
  currentCourse: string
  currentDeck: string
  onOpenDeck: (coursePath: string, notesPath: string) => void
  onImportNewDeck: () => void
}

// Courses and their decks are only listed while the panel is open, and
// re-fetched each time it opens, so a deck imported elsewhere in this
// session (or a course typed fresh into the import screen) always shows up
// without needing its own cache-invalidation logic.
export function LibrarySwitcher({
  libraryRoot,
  currentCourse,
  currentDeck,
  onOpenDeck,
  onImportNewDeck
}: LibrarySwitcherProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [courses, setCourses] = useState<string[] | null>(null)
  const [decksByCourse, setDecksByCourse] = useState<Record<string, DeckSummary[]>>({})
  const [expandedCourse, setExpandedCourse] = useState<string | null>(null)

  async function openPanel(): Promise<void> {
    setOpen(true)
    setExpandedCourse(null)
    setDecksByCourse({})
    const names = await window.api.listCourses(libraryRoot)
    setCourses(names)
  }

  async function toggleCourse(courseName: string): Promise<void> {
    if (expandedCourse === courseName) {
      setExpandedCourse(null)
      return
    }
    setExpandedCourse(courseName)
    if (decksByCourse[courseName]) return

    const decks = await window.api.listDecks(joinPath(libraryRoot, courseName))
    setDecksByCourse((previous) => ({ ...previous, [courseName]: decks }))
  }

  return (
    <>
      <button className="library-switcher-trigger" onClick={openPanel} aria-haspopup="dialog">
        {currentCourse} / {currentDeck}
      </button>
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div
            className="modal-panel library-switcher-panel"
            role="dialog"
            aria-label="Switch course or deck"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>Courses</h2>
            <button
              className="library-switcher-import"
              onClick={() => {
                setOpen(false)
                onImportNewDeck()
              }}
            >
              Import a new deck...
            </button>
            {courses === null && <p>Loading...</p>}
            {courses !== null && courses.length === 0 && <p>No other courses yet.</p>}
            <ul className="library-switcher-courses">
              {courses?.map((courseName) => (
                <li key={courseName}>
                  <button
                    className="library-switcher-course"
                    aria-expanded={expandedCourse === courseName}
                    onClick={() => toggleCourse(courseName)}
                  >
                    {courseName}
                  </button>
                  {expandedCourse === courseName && (
                    <ul className="library-switcher-decks">
                      {(decksByCourse[courseName] ?? []).map((deck) => (
                        <li key={deck.notesPath}>
                          <button
                            aria-current={
                              courseName === currentCourse && deck.deckName === currentDeck
                            }
                            onClick={() => {
                              setOpen(false)
                              onOpenDeck(deck.coursePath, deck.notesPath)
                            }}
                          >
                            {deck.deckName}
                          </button>
                        </li>
                      ))}
                      {decksByCourse[courseName]?.length === 0 && (
                        <li className="library-switcher-empty">No decks in this course yet.</li>
                      )}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            <button onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </>
  )
}
