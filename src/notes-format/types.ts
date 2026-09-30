export type CaptureMode = 'slide-by-slide' | 'continuous'

export interface SlideNote {
  page: number
  fingerprint: string
  // Empty strings mean this section has no pre-filled header (continuous
  // mode): no slide image, no extracted-text quote, just the heading and
  // whatever the student has typed or snipped into `notes` so far.
  imagePath: string
  imageAlt: string
  extractedText: string
  // Starred for later review (spec.md's "review mode" idea). Purely a flag
  // on the section; browsing starred slides is not implemented yet.
  bookmarked: boolean
  notes: string
}

export interface NotesDocument {
  version: 1
  course: string
  deck: string
  mode: CaptureMode
  slides: SlideNote[]
}
