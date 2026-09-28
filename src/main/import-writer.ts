import { join, basename, extname } from 'path'
import { promises as fs } from 'fs'
import {
  computeFingerprint,
  sanitizeFileNamePart,
  serializeNotesDocument,
  type NotesDocument,
  type SlideNote
} from '../notes-format'
import type { ImportDeckRequest, ImportDeckResult } from '../shared/import-types'
import { writeFileAtomic } from './fs-atomic'

export async function importDeck(request: ImportDeckRequest): Promise<ImportDeckResult> {
  const courseFolderName = sanitizeFileNamePart(request.course)
  const deckBaseName = sanitizeFileNamePart(
    basename(request.deckFileName, extname(request.deckFileName))
  )
  const deckExtension = extname(request.deckFileName) || '.pdf'

  const coursePath = join(request.rootPath, courseFolderName)
  const assetsPath = join(coursePath, 'assets')
  const decksPath = join(coursePath, 'decks')

  await fs.mkdir(assetsPath, { recursive: true })
  await fs.mkdir(decksPath, { recursive: true })

  const originalPdf = await fs.readFile(request.pdfPath)
  await writeFileAtomic(join(decksPath, `${deckBaseName}${deckExtension}`), originalPdf)

  const slides: SlideNote[] = []
  for (const slide of request.slides) {
    const imageName = `${deckBaseName}-${String(slide.page).padStart(3, '0')}.png`
    await writeFileAtomic(join(assetsPath, imageName), Buffer.from(slide.png))

    slides.push({
      page: slide.page,
      fingerprint: computeFingerprint(slide.extractedText),
      imagePath: `assets/${imageName}`,
      imageAlt: `slide ${slide.page}`,
      extractedText: slide.extractedText,
      notes: ''
    })
  }

  const doc: NotesDocument = {
    version: 1,
    course: request.course,
    deck: request.deckFileName,
    slides
  }

  const notesPath = join(coursePath, `${deckBaseName}.md`)
  await writeFileAtomic(notesPath, Buffer.from(serializeNotesDocument(doc), 'utf-8'))

  return { coursePath, notesPath }
}
