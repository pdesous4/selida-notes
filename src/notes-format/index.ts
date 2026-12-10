export type { CaptureMode, NotesDocument, SlideNote } from './types'
export { computeFingerprint } from './fingerprint'
export { sanitizeFileNamePart } from './sanitize'
export { serializeNotesDocument } from './serialize'
export { parseNotesDocument } from './parse'
export { searchSlides, type SlideMatch } from './search'
export { exportDeckToMarkdown, exportCourseToMarkdown } from './export-markdown'
export { markdownImageDestination } from './image-destination'
export { repairBrokenSnips, type SnipRepairResult } from './repair-snips'
export {
  planDeckUpdate,
  appendUnmatchedNotesSlide,
  type RevisedSlideInput,
  type MatchedSlide,
  type UnmatchedOldNotes,
  type DeckUpdatePlan
} from './update-deck'
