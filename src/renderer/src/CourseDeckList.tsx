import type { DeckSummary } from '../../shared/deck'

interface CourseDeckListProps {
  courses: string[] | null
  decksByCourse: Record<string, DeckSummary[]>
  expandedCourse: string | null
  currentCourse: string
  currentDeck: string
  onToggleCourse: (courseName: string) => void
  onOpenDeck: (coursePath: string, notesPath: string) => void
  onAddDeck: (courseName: string) => void
  onRenameCourse: (courseName: string) => void
  onDeleteCourse: (courseName: string) => void
  onRenameDeck: (deck: DeckSummary) => void
  onDeleteDeck: (deck: DeckSummary) => void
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
  onRenameCourse,
  onDeleteCourse,
  onRenameDeck,
  onDeleteDeck
}: CourseDeckListProps): React.JSX.Element {
  return (
    <>
      {courses === null && <p>Loading...</p>}
      {courses !== null && courses.length === 0 && <p>No courses yet.</p>}
      <ul className="course-deck-list-courses">
        {courses?.map((courseName) => (
          <li key={courseName}>
            <div className="course-deck-list-row">
              <button
                className="course-deck-list-course"
                aria-expanded={expandedCourse === courseName}
                onClick={() => onToggleCourse(courseName)}
              >
                {courseName}
              </button>
              <button
                className="course-deck-list-action"
                aria-label={`Add a deck to ${courseName}`}
                onClick={() => onAddDeck(courseName)}
              >
                Add deck
              </button>
              <button
                className="course-deck-list-action"
                aria-label={`Rename ${courseName}`}
                onClick={() => onRenameCourse(courseName)}
              >
                Rename
              </button>
              <button
                className="course-deck-list-action course-deck-list-action-delete"
                aria-label={`Delete ${courseName}`}
                onClick={() => onDeleteCourse(courseName)}
              >
                Delete
              </button>
            </div>
            {expandedCourse === courseName && (
              <ul className="course-deck-list-decks">
                {(decksByCourse[courseName] ?? []).map((deck) => (
                  <li key={deck.notesPath}>
                    <div className="course-deck-list-row">
                      <button
                        aria-current={courseName === currentCourse && deck.deckName === currentDeck}
                        onClick={() => onOpenDeck(deck.coursePath, deck.notesPath)}
                      >
                        {deck.deckName}
                      </button>
                      <button
                        className="course-deck-list-action"
                        aria-label={`Rename ${deck.deckName}`}
                        onClick={() => onRenameDeck(deck)}
                      >
                        Rename
                      </button>
                      <button
                        className="course-deck-list-action course-deck-list-action-delete"
                        aria-label={`Delete ${deck.deckName}`}
                        onClick={() => onDeleteDeck(deck)}
                      >
                        Delete
                      </button>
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
