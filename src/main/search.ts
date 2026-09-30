import { join, basename, extname } from 'path'
import { promises as fs } from 'fs'
import { parseNotesDocument, searchSlides, type SlideMatch } from '../notes-format'
import type { SearchResult } from '../shared/search'

// Capped so a broad query against a large library can't return an
// unbounded (and unusably long) result list. Simple to raise later if it
// ever feels too small in practice.
const MAX_RESULTS = 50

// No separate index to build or keep in sync - every search just walks
// the library's course folders, parses each deck's .md file, and reuses
// notes-format's pure searchSlides matcher. Slower than a real database
// for a huge library, but there is no huge library here: a personal
// collection of course notes is at most a few dozen decks, and this is
// simple enough for anyone to read and change.
export async function searchLibrary(libraryRoot: string, query: string): Promise<SearchResult[]> {
  if (query.trim().length === 0) return []

  const results: SearchResult[] = []
  const courseEntries = await fs.readdir(libraryRoot, { withFileTypes: true }).catch(() => [])

  for (const courseEntry of courseEntries) {
    if (!courseEntry.isDirectory()) continue
    const coursePath = join(libraryRoot, courseEntry.name)

    const deckEntries = await fs.readdir(coursePath, { withFileTypes: true }).catch(() => [])
    for (const deckEntry of deckEntries) {
      if (!deckEntry.isFile() || extname(deckEntry.name) !== '.md') continue

      const notesPath = join(coursePath, deckEntry.name)
      const found = await searchOneDeck(notesPath, query)

      for (const match of found) {
        results.push({
          course: courseEntry.name,
          coursePath,
          deckName: basename(deckEntry.name, '.md'),
          notesPath,
          page: match.page,
          snippet: match.snippet
        })
        if (results.length >= MAX_RESULTS) return results
      }
    }
  }

  return results
}

async function searchOneDeck(notesPath: string, query: string): Promise<SlideMatch[]> {
  try {
    const markdown = await fs.readFile(notesPath, 'utf-8')
    return searchSlides(parseNotesDocument(markdown).slides, query)
  } catch {
    // Unreadable or unparsable file (mid-write, corrupted, wrong schema
    // version, ...) - skip it rather than failing the whole search.
    return []
  }
}
