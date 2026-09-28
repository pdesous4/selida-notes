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

// Windows can briefly lock a file (antivirus, OneDrive), so write to a temp
// path first and retry the rename rather than risk a half-written file.
async function writeFileAtomic(filePath: string, data: Buffer): Promise<void> {
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(tempPath, data)

  const attempts = 5
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await fs.rename(tempPath, filePath)
      return
    } catch (error) {
      if (attempt === attempts) throw error
      await new Promise((resolve) => setTimeout(resolve, 100 * attempt))
    }
  }
}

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
