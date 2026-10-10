import { join, dirname, basename, extname } from 'path'
import { promises as fs } from 'fs'
import {
  parseNotesDocument,
  sanitizeFileNamePart,
  serializeNotesDocument,
  planDeckUpdate,
  appendUnmatchedNotesSlide,
  type NotesDocument,
  type SlideNote
} from '../notes-format'
import type { ExtractedSlide } from '../shared/import-types'
import type { ApplyDeckUpdateResult } from '../shared/update-types'
import { slideAssetFileName } from '../shared/slide-asset-path'
import { writeFileAtomic } from './fs-atomic'

// Re-imports a revised PDF into an *existing* deck, carrying notes over to
// whichever slides still have exactly the same extracted text (see
// notes-format/update-deck.ts for why only an exact match counts) rather
// than starting over. The deck's own file name (and so the asset-naming
// convention already used for its images) is kept from the existing
// document, not taken from whatever the newly-picked PDF happens to be
// called - this replaces the deck's *content*, not its identity.
export async function applyDeckUpdate(
  notesPath: string,
  pdfPath: string,
  newSlides: ExtractedSlide[]
): Promise<ApplyDeckUpdateResult> {
  const oldDoc = parseNotesDocument(await fs.readFile(notesPath, 'utf-8'))

  const coursePath = dirname(notesPath)
  const deckBaseName = sanitizeFileNamePart(basename(oldDoc.deck, extname(oldDoc.deck)))
  const deckExtension = extname(oldDoc.deck) || '.pdf'
  const assetsPath = join(coursePath, 'assets')
  const decksPath = join(coursePath, 'decks')
  const backupsPath = join(coursePath, 'backups')

  await fs.mkdir(assetsPath, { recursive: true })
  await fs.mkdir(decksPath, { recursive: true })
  await fs.mkdir(backupsPath, { recursive: true })

  // Backed up before anything else is touched - the matching below is
  // deliberately conservative (exact content match only), but a mistake
  // here should still be recoverable outside the app, the same safety net
  // Delete already gives (to a folder instead of the recycle bin, since
  // this replaces content rather than deleting anything).
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = join(backupsPath, `${deckBaseName}-${timestamp}.md`)
  await fs.copyFile(notesPath, backupPath)

  const plan = planDeckUpdate(
    oldDoc,
    newSlides.map((slide) => ({ page: slide.page, extractedText: slide.extractedText }))
  )

  const originalPdf = await fs.readFile(pdfPath)
  await writeFileAtomic(join(decksPath, `${deckBaseName}${deckExtension}`), originalPdf)

  const slides: SlideNote[] = []
  for (const matched of plan.slides) {
    // The rendered image is always saved, regardless of mode - same as a
    // fresh import, the slide viewer needs every page even when its notes
    // section has no pre-filled header. Old images for page numbers the
    // revised deck no longer has are left in place rather than cleaned up
    // - harmless leftover disk usage, not a correctness issue.
    const imageName = slideAssetFileName(deckBaseName, matched.page)
    const png = newSlides.find((slide) => slide.page === matched.page)?.png
    if (png) await writeFileAtomic(join(assetsPath, imageName), Buffer.from(png))

    slides.push(
      oldDoc.mode === 'continuous'
        ? {
            page: matched.page,
            fingerprint: matched.fingerprint,
            imagePath: '',
            imageAlt: '',
            extractedText: '',
            bookmarked: matched.bookmarked,
            notes: matched.notes
          }
        : {
            page: matched.page,
            fingerprint: matched.fingerprint,
            imagePath: `assets/${imageName}`,
            imageAlt: `slide ${matched.page}`,
            extractedText: '',
            bookmarked: matched.bookmarked,
            notes: matched.notes
          }
    )
  }

  const doc: NotesDocument = {
    version: 1,
    course: oldDoc.course,
    deck: oldDoc.deck,
    mode: oldDoc.mode,
    slides: appendUnmatchedNotesSlide(slides, plan.unmatchedOldNotes)
  }

  await writeFileAtomic(notesPath, Buffer.from(serializeNotesDocument(doc), 'utf-8'))

  return {
    coursePath,
    notesPath,
    backupPath,
    matchedCount: plan.slides.filter((slide) => slide.matched).length,
    newSlideCount: plan.slides.filter((slide) => !slide.matched).length,
    unmatchedOldCount: plan.unmatchedOldNotes.length
  }
}
