import type { NotesDocument, SlideNote } from './types'
import { computeFingerprint } from './fingerprint'

export interface RevisedSlideInput {
  page: number
  extractedText: string
}

// One new-deck slide, matched (or not) against the old deck by content.
export interface MatchedSlide {
  page: number
  extractedText: string
  fingerprint: string
  notes: string
  bookmarked: boolean
  matched: boolean
}

export interface UnmatchedOldNotes {
  page: number
  notes: string
}

export interface DeckUpdatePlan {
  slides: MatchedSlide[]
  // Old slides whose content doesn't match anything in the revised deck
  // (reordered beyond recognition, or genuinely removed) *and* that had
  // real notes written on them - an old slide with no notes just drops out
  // silently, since there's nothing to lose. Never discarded outright: the
  // caller folds these into a trailing section of the merged document, so
  // a slide that no longer matches still doesn't cost the student anything
  // they wrote.
  unmatchedOldNotes: UnmatchedOldNotes[]
}

// Matches by *content*, not page number - the same reason slides carry a
// fingerprint from the start (see docs/spec.md's "Risks and notes"): a
// professor's revision can insert, remove, or reorder slides, so "slide 5"
// in the old deck and "slide 5" in the new one are not reliably the same
// slide. An exact match on the extracted text (same fingerprint) is the
// only signal trusted here - deliberately no fuzzy/approximate matching,
// since a wrong guess would silently attach one slide's notes to a
// different slide's content, which is worse than not matching at all.
export function planDeckUpdate(
  oldDoc: NotesDocument,
  newSlides: RevisedSlideInput[]
): DeckUpdatePlan {
  const oldByFingerprint = new Map<string, SlideNote>()
  for (const slide of oldDoc.slides) {
    // A handful of slides can legitimately share one fingerprint (several
    // blank or divider slides, say) - keeping the first is as good as any
    // other choice and keeps this deterministic.
    if (!oldByFingerprint.has(slide.fingerprint)) {
      oldByFingerprint.set(slide.fingerprint, slide)
    }
  }

  const matchedFingerprints = new Set<string>()
  const slides: MatchedSlide[] = newSlides.map(({ page, extractedText }) => {
    const fingerprint = computeFingerprint(extractedText)
    const match = oldByFingerprint.get(fingerprint)
    if (match) matchedFingerprints.add(fingerprint)
    return {
      page,
      extractedText,
      fingerprint,
      notes: match?.notes ?? '',
      bookmarked: match?.bookmarked ?? false,
      matched: match !== undefined
    }
  })

  const unmatchedOldNotes: UnmatchedOldNotes[] = oldDoc.slides
    .filter((slide) => !matchedFingerprints.has(slide.fingerprint) && slide.notes.trim().length > 0)
    .map((slide) => ({ page: slide.page, notes: slide.notes }))

  return { slides, unmatchedOldNotes }
}

// Folds unmatchedOldNotes into one trailing, no-header slide section
// (continuous-mode style - no image to pre-fill, there's no slide left to
// show) rather than one per lost slide, so the merged document gets at
// most one extra section no matter how many slides didn't match.
export function appendUnmatchedNotesSlide(
  slides: SlideNote[],
  unmatchedOldNotes: UnmatchedOldNotes[]
): SlideNote[] {
  if (unmatchedOldNotes.length === 0) return slides

  const page = slides.length > 0 ? Math.max(...slides.map((slide) => slide.page)) + 1 : 1
  // A level-3 heading, not 2 - level 2 is reserved for the slide's own
  // "## Slide N" marker (see docs/notes-format.md's "Rich text" section);
  // the editor's heading extension doesn't even allow level 2 anywhere
  // else, so using it here risks the markdown parser mishandling it.
  const notes = [
    '### Notes from slides that no longer match after updating to a revised deck',
    '',
    ...unmatchedOldNotes.flatMap((entry) => [
      `**From old Slide ${entry.page}:**`,
      '',
      entry.notes,
      ''
    ])
  ]
    .join('\n')
    .trimEnd()

  return [
    ...slides,
    {
      page,
      fingerprint: computeFingerprint(notes),
      imagePath: '',
      imageAlt: '',
      extractedText: '',
      bookmarked: false,
      notes
    }
  ]
}
