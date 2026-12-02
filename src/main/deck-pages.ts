import { dirname, join, basename } from 'path'

// Each deck's remembered slide, keyed by the deck's notes file path, so
// bouncing between lectures returns to wherever you were in each one -
// not just in the deck you happened to have open last. Lives in the app's
// config.json (a per-machine preference), never in the notes files
// themselves, so changing slides never rewrites anyone's Markdown.
export type DeckPages = Record<string, number>

// Pure helpers (no Electron, no file access) so the rename/delete
// bookkeeping is easy to unit test. Each returns a new object.

export function withDeckPage(pages: DeckPages, notesPath: string, page: number): DeckPages {
  return { ...pages, [notesPath]: page }
}

export function renameDeckInPages(
  pages: DeckPages,
  oldNotesPath: string,
  newNotesPath: string
): DeckPages {
  if (!(oldNotesPath in pages)) return pages
  const { [oldNotesPath]: page, ...rest } = pages
  return { ...rest, [newNotesPath]: page }
}

export function deleteDeckFromPages(pages: DeckPages, notesPath: string): DeckPages {
  if (!(notesPath in pages)) return pages
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropping this key
  const { [notesPath]: _removed, ...rest } = pages
  return rest
}

// A deck's notes file sits directly inside its course folder, so a deck
// belongs to a course exactly when its parent folder is that course.
function isInCourse(notesPath: string, coursePath: string): boolean {
  return dirname(notesPath) === coursePath
}

export function renameCourseInPages(
  pages: DeckPages,
  oldCoursePath: string,
  newCoursePath: string
): DeckPages {
  const result: DeckPages = {}
  for (const [notesPath, page] of Object.entries(pages)) {
    const key = isInCourse(notesPath, oldCoursePath)
      ? join(newCoursePath, basename(notesPath))
      : notesPath
    result[key] = page
  }
  return result
}

export function deleteCourseFromPages(pages: DeckPages, coursePath: string): DeckPages {
  const result: DeckPages = {}
  for (const [notesPath, page] of Object.entries(pages)) {
    if (!isInCourse(notesPath, coursePath)) result[notesPath] = page
  }
  return result
}
