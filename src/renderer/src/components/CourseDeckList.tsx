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
}

function PlusIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path fill="currentColor" d="M7 1h2v6h6v2H9v6H7V9H1V7h6V1Z" />
    </svg>
  )
}

function PencilIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        fill="currentColor"
        d="M11.3 1.3a1 1 0 0 1 1.4 0l2 2a1 1 0 0 1 0 1.4l-8 8-3.7 1 1-3.7 8-8Zm.3 1.8-7 7-.4 1.6 1.6-.4 7-7-1.2-1.2Z"
      />
    </svg>
  )
}

function TrashIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6 1.5h4l.5 1H14v1H2v-1h3.5l.5-1ZM3.5 5h9l-.6 8.6a1 1 0 0 1-1 .9H5.1a1 1 0 0 1-1-.9L3.5 5Zm2 1.5.4 7h1l-.3-7h-1.1Zm2.5 0v7h1v-7h-1Zm2.5 0-.3 7h1l.4-7h-1.1Z"
      />
    </svg>
  )
}

function ExportIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        fill="currentColor"
        d="M7.25 1h1.5v7.69l2.1-2.1 1.06 1.06L8 11.56l-3.91-3.9 1.06-1.07 2.1 2.1V1ZM2 11h1.5v2.5h9V11H14v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-3Z"
      />
    </svg>
  )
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
  onDeleteDeck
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
                  &#9656;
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
                  <PlusIcon />
                </button>
                <button
                  className="course-deck-list-icon-button"
                  aria-label={`Rename ${courseName}`}
                  title="Rename"
                  onClick={() => onRenameCourse(courseName)}
                >
                  <PencilIcon />
                </button>
                <button
                  className="course-deck-list-icon-button"
                  aria-label={`Export ${courseName}`}
                  title="Export all decks to one file"
                  onClick={() => onExportCourse(courseName)}
                >
                  <ExportIcon />
                </button>
                <button
                  className="course-deck-list-icon-button course-deck-list-icon-button-delete"
                  aria-label={`Delete ${courseName}`}
                  title="Delete"
                  onClick={() => onDeleteCourse(courseName)}
                >
                  <TrashIcon />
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
                          <PencilIcon />
                        </button>
                        <button
                          className="course-deck-list-icon-button course-deck-list-icon-button-delete"
                          aria-label={`Delete ${deck.deckName}`}
                          title="Delete"
                          onClick={() => onDeleteDeck(deck)}
                        >
                          <TrashIcon />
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
