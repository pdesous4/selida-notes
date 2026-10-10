import { join, dirname, basename, extname } from 'path'
import { promises as fs } from 'fs'
import {
  parseNotesDocument,
  sanitizeFileNamePart,
  exportDeckToMarkdown,
  exportCourseToMarkdown,
  type NotesDocument
} from '../notes-format'
import { writeFileAtomic } from './fs-atomic'

// A dedicated subfolder, not the course root: an export file sitting
// alongside the real decks would otherwise show up as if it were one of
// them (library:listDecks and search both just glob every top-level .md
// file in a course folder) - a subfolder is invisible to that without
// either of them needing to know an export file even exists.
function exportsDir(coursePath: string): string {
  return join(coursePath, 'exports')
}

async function writeExportFile(
  coursePath: string,
  fileName: string,
  markdown: string
): Promise<string> {
  const dir = exportsDir(coursePath)
  await fs.mkdir(dir, { recursive: true })
  const exportPath = join(dir, fileName)
  await writeFileAtomic(exportPath, Buffer.from(markdown, 'utf-8'))
  return exportPath
}

export async function exportDeck(notesPath: string): Promise<string> {
  const markdown = await fs.readFile(notesPath, 'utf-8')
  const doc = parseNotesDocument(markdown)
  const coursePath = dirname(notesPath)
  const deckBaseName = sanitizeFileNamePart(basename(doc.deck, extname(doc.deck)))
  return writeExportFile(coursePath, `${deckBaseName}.md`, exportDeckToMarkdown(doc))
}

export async function exportCourse(coursePath: string): Promise<string> {
  const entries = await fs.readdir(coursePath, { withFileTypes: true })
  const docs: NotesDocument[] = []
  for (const entry of entries) {
    if (!entry.isFile() || extname(entry.name) !== '.md') continue
    const markdown = await fs.readFile(join(coursePath, entry.name), 'utf-8')
    docs.push(parseNotesDocument(markdown))
  }

  const courseName = basename(coursePath)
  const fileName = `${sanitizeFileNamePart(courseName)} - all decks.md`
  return writeExportFile(coursePath, fileName, exportCourseToMarkdown(docs))
}
