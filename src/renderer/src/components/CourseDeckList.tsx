import { ChevronRight, Download, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react'
import type { DeckSummary } from '../../../shared/deck'

interface CourseDeckListProps {
  courses: string[] | null
  decksByCourse: Record<string, DeckSummary[]>
  expandedCourse: string | null
  currentCourse: string
  currentDeck: string
  onToggleCourse: (courseName: string) => void
  onOpenDeck: (coursePath: string, notesPath: string) => void
  onAddDeck: (courseName: string) => void
  onExportCourse: (courseName: string) => void
  onRenameCourse: (courseName: string) => void
  onDeleteCourse: (courseName: string) => void
  onRenameDeck: (deck: DeckSummary) => void
  onDeleteDeck: (deck: DeckSummary) => void
  onShowCourseInExplorer: (courseName: string) => void
  onShowDeckInExplorer: (deck: DeckSummary) => void
}

// Pure rendering, used by the full-page HomeScreen (see use-course-browser.ts
// for the data-fetching it drives it with).
export function CourseDeckList({
  courses,
  decksByCourse,
  expandedCourse,
  currentCourse,
  currentDeck,
  onToggleCourse,
  onOpenDeck,
  onAddDeck,
  onExportCourse,
  onRenameCourse,
  onDeleteCourse,
  onRenameDeck,
  onDeleteDeck,
  onShowCourseInExplorer,
  onShowDeckInExplorer
}: CourseDeckListProps): React.JSX.Element {
  return (
    <>
      {courses === null && <p>Loading...</p>}
      {courses !== null && courses.length === 0 && <p>No courses yet.</p>}
      <ul className="course-deck-list-courses">
        {courses?.map((courseName) => (
          <li key={courseName}>
            <div className="course-deck-list-row course-deck-list-row-course">
              <button
                className="course-deck-list-course"
                aria-expanded={expandedCourse === courseName}
                onClick={() => onToggleCourse(courseName)}
              >
                <span
                  className={`course-deck-list-chevron${
                    expandedCourse === courseName ? ' course-deck-list-chevron-open' : ''
                  }`}
                  aria-hidden="true"
                >
                  <ChevronRight size={14} />
                </span>
                {courseName}
              </button>
              <div className="course-deck-list-row-actions">
                <button
                  className="course-deck-list-icon-button"
                  aria-label={`Add a deck to ${courseName}`}
                  title="Add a deck"
                  onClick={() => onAddDeck(courseName)}
                >
                  <Plus size={15} aria-hidden="true" />
                </button>
                <button
                  className="course-deck-list-icon-button"
                  aria-label={`Rename ${courseName}`}
                  title="Rename"
                  onClick={() => onRenameCourse(courseName)}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>
                <button
                  className="course-deck-list-icon-button"
                  aria-label={`Export ${courseName}`}
                  title="Export all decks to one file"
                  onClick={() => onExportCourse(courseName)}
                >
                  <Download size={15} aria-hidden="true" />
                </button>
                <button
                  className="course-deck-list-icon-button"
                  aria-label={`Show ${courseName} in Explorer`}
                  title="Show in Explorer"
                  onClick={() => onShowCourseInExplorer(courseName)}
                >
                  <FolderOpen size={15} aria-hidden="true" />
                </button>
                <button
                  className="course-deck-list-icon-button course-deck-list-icon-button-delete"
                  aria-label={`Delete ${courseName}`}
                  title="Delete"
                  onClick={() => onDeleteCourse(courseName)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
            {expandedCourse === courseName && (
              <ul className="course-deck-list-decks">
                {/* Not yet fetched (undefined) is a distinct state from
                    fetched-and-empty ([]) below - without telling them
                    apart, expanding a course would flash "No decks in this
                    course yet" for a moment even when it has some, every
                    time, until the fetch actually resolves. */}
                {decksByCourse[courseName] === undefined && (
                  <li className="course-deck-list-empty">Loading...</li>
                )}
                {(decksByCourse[courseName] ?? []).map((deck) => (
                  <li key={deck.notesPath}>
                    <div className="course-deck-list-row course-deck-list-row-deck">
                      <button
                        className="course-deck-list-deck"
                        aria-current={courseName === currentCourse && deck.deckName === currentDeck}
                        onClick={() => onOpenDeck(deck.coursePath, deck.notesPath)}
                      >
                        {deck.deckName}
                      </button>
                      <div className="course-deck-list-row-actions">
                        <button
                          className="course-deck-list-icon-button"
                          aria-label={`Rename ${deck.deckName}`}
                          title="Rename"
                          onClick={() => onRenameDeck(deck)}
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button
                          className="course-deck-list-icon-button"
                          aria-label={`Show ${deck.deckName} in Explorer`}
                          title="Show in Explorer"
                          onClick={() => onShowDeckInExplorer(deck)}
                        >
                          <FolderOpen size={15} aria-hidden="true" />
                        </button>
                        <button
                          className="course-deck-list-icon-button course-deck-list-icon-button-delete"
                          aria-label={`Delete ${deck.deckName}`}
                          title="Delete"
                          onClick={() => onDeleteDeck(deck)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
                {decksByCourse[courseName]?.length === 0 && (
                  <li className="course-deck-list-empty">No decks in this course yet.</li>
                )}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
