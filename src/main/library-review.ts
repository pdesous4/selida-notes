import { join, basename, extname } from 'path'
import { promises as fs } from 'fs'
import { parseNotesDocument } from '../notes-format'
import type { LibraryBookmark } from '../shared/review'

// Same walk as search.ts's searchLibrary - every course folder, every
// top-level .md file in it (so a course's exports/ subfolder is already
// invisible here, same as to listDecks and search) - collecting starred
// slides instead of text matches. No separate index, for the same reason
// search doesn't need one: a personal collection of course notes is small
// enough for a fresh walk on every open.
export async function listLibraryBookmarks(libraryRoot: string): Promise<LibraryBookmark[]> {
  const results: LibraryBookmark[] = []
  const courseEntries = await fs.readdir(libraryRoot, { withFileTypes: true }).catch(() => [])

  for (const courseEntry of courseEntries) {
    if (!courseEntry.isDirectory()) continue
    const coursePath = join(libraryRoot, courseEntry.name)

    const deckEntries = await fs.readdir(coursePath, { withFileTypes: true }).catch(() => [])
    for (const deckEntry of deckEntries) {
      if (!deckEntry.isFile() || extname(deckEntry.name) !== '.md') continue

      const notesPath = join(coursePath, deckEntry.name)
      let doc
      try {
        doc = parseNotesDocument(await fs.readFile(notesPath, 'utf-8'))
      } catch {
        // Unreadable or unparsable file (mid-write, corrupted, wrong
        // schema version, ...) - skip it rather than failing the whole scan.
        continue
      }

      for (const slide of doc.slides) {
        if (!slide.bookmarked) continue
        results.push({
          coursePath,
          notesPath,
          course: courseEntry.name,
          deckName: basename(deckEntry.name, '.md'),
          deckFileName: doc.deck,
          page: slide.page
        })
      }
    }
  }

  return results
}
