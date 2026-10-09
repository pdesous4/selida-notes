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
import { slideAssetFileName } from '../shared/slide-asset-path'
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
    // The rendered image is always saved, regardless of mode - the slide
    // viewer needs every page even when its notes section starts empty.
    const imageName = slideAssetFileName(deckBaseName, slide.page)
    await writeFileAtomic(join(assetsPath, imageName), Buffer.from(slide.png))

    slides.push(
      request.mode === 'continuous'
        ? {
            page: slide.page,
            fingerprint: computeFingerprint(slide.extractedText),
            imagePath: '',
            imageAlt: '',
            extractedText: '',
            bookmarked: false,
            notes: ''
          }
        : {
            page: slide.page,
            // The fingerprint still comes from the slide's real extracted
            // text (slide identity shouldn't depend on whether that text
            // is ever shown), even though it's no longer copied into the
            // section below.
            fingerprint: computeFingerprint(slide.extractedText),
            imagePath: `assets/${imageName}`,
            imageAlt: `slide ${slide.page}`,
            extractedText: '',
            bookmarked: false,
            notes: ''
          }
    )
  }

  const doc: NotesDocument = {
    version: 1,
    course: request.course,
    deck: request.deckFileName,
    mode: request.mode,
    slides
  }

  const notesPath = join(coursePath, `${deckBaseName}.md`)
  await writeFileAtomic(notesPath, Buffer.from(serializeNotesDocument(doc), 'utf-8'))

  return { coursePath, notesPath }
}
