import { join, basename, extname, dirname } from 'path'
import { promises as fs } from 'fs'
import { shell } from 'electron'
import { parseNotesDocument, sanitizeFileNamePart } from '../notes-format'
import {
  getLastOpenedDeck,
  setLastOpenedDeck,
  clearLastOpenedDeck,
  updateDeckPages
} from './config'
import {
  renameDeckInPages,
  deleteDeckFromPages,
  renameCourseInPages,
  deleteCourseFromPages
} from './deck-pages'

async function pathExists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

// Moves to the OS recycle bin rather than deleting outright, so a course or
// deck removed by mistake can still be recovered from outside the app.
// Silently does nothing if there's nothing at that path (a deck deleted
// here may never have had, say, a decks/<name>.pdf archival copy).
async function trashIfExists(path: string): Promise<void> {
  if (await pathExists(path)) await shell.trashItem(path)
}

// Assets (slide images, snips) for a deck are named `<prefix>-...` in the
// course's shared assets/ folder, where <prefix> is derived from the notes
// file's own `deck:` front matter - NOT from the .md file's current name,
// since renameDeck only ever renames the .md file itself (see its comment).
function deckAssetPrefix(deckFileName: string): string {
  return sanitizeFileNamePart(basename(deckFileName, extname(deckFileName)))
}

export async function renameCourse(coursePath: string, newName: string): Promise<string> {
  const sanitized = sanitizeFileNamePart(newName)
  if (sanitized.length === 0) throw new Error('Course name cannot be empty.')

  const newCoursePath = join(dirname(coursePath), sanitized)
  if (newCoursePath === coursePath) return coursePath
  if (await pathExists(newCoursePath)) {
    throw new Error(`A course named "${sanitized}" already exists.`)
  }

  await fs.rename(coursePath, newCoursePath)
  await updateDeckPages((pages) => renameCourseInPages(pages, coursePath, newCoursePath))

  const last = await getLastOpenedDeck()
  if (last?.coursePath === coursePath) {
    await setLastOpenedDeck({
      coursePath: newCoursePath,
      notesPath: join(newCoursePath, basename(last.notesPath)),
      page: last.page
    })
  }

  return newCoursePath
}

export async function deleteCourse(coursePath: string): Promise<void> {
  await trashIfExists(coursePath)
  await updateDeckPages((pages) => deleteCourseFromPages(pages, coursePath))

  const last = await getLastOpenedDeck()
  if (last?.coursePath === coursePath) await clearLastOpenedDeck()
}

// Only the .md file moves - asset paths are resolved from the notes file's
// `deck:` front matter (see src/renderer/src/App.tsx's loadDeck), not from
// the .md file's own name, so nothing else needs to change on disk. The
// display name shown throughout the app (library:listDecks' deckName) is
// the .md file's basename, so this alone is a complete, correct rename.
export async function renameDeck(notesPath: string, newName: string): Promise<string> {
  const sanitized = sanitizeFileNamePart(newName)
  if (sanitized.length === 0) throw new Error('Deck name cannot be empty.')

  const newNotesPath = join(dirname(notesPath), `${sanitized}.md`)
  if (newNotesPath === notesPath) return notesPath
  if (await pathExists(newNotesPath)) {
    throw new Error(`A deck named "${sanitized}" already exists in this course.`)
  }

  await fs.rename(notesPath, newNotesPath)
  await updateDeckPages((pages) => renameDeckInPages(pages, notesPath, newNotesPath))

  const last = await getLastOpenedDeck()
  if (last?.notesPath === notesPath) {
    await setLastOpenedDeck({
      coursePath: last.coursePath,
      notesPath: newNotesPath,
      page: last.page
    })
  }

  return newNotesPath
}

export async function deleteDeck(notesPath: string): Promise<void> {
  const coursePath = dirname(notesPath)

  // Read the real asset prefix from front matter before trashing the notes
  // file itself - it may differ from the .md file's current name if this
  // deck was renamed earlier (see renameDeck above).
  let assetPrefix: string | null = null
  try {
    const markdown = await fs.readFile(notesPath, 'utf-8')
    assetPrefix = deckAssetPrefix(parseNotesDocument(markdown).deck)
  } catch {
    // Notes file already gone or unparsable - nothing left to derive the
    // asset prefix from, so just remove whatever's left at notesPath.
  }

  await trashIfExists(notesPath)
  await updateDeckPages((pages) => deleteDeckFromPages(pages, notesPath))

  if (assetPrefix) {
    const assetsPath = join(coursePath, 'assets')
    const assetEntries = await fs.readdir(assetsPath).catch(() => [] as string[])
    for (const entry of assetEntries) {
      if (entry.startsWith(`${assetPrefix}-`)) {
        await trashIfExists(join(assetsPath, entry))
      }
    }

    const decksPath = join(coursePath, 'decks')
    const deckEntries = await fs.readdir(decksPath).catch(() => [] as string[])
    for (const entry of deckEntries) {
      if (basename(entry, extname(entry)) === assetPrefix) {
        await trashIfExists(join(decksPath, entry))
      }
    }
  }

  const last = await getLastOpenedDeck()
  if (last?.notesPath === notesPath) await clearLastOpenedDeck()
}
