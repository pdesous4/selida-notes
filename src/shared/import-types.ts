import type { CaptureMode } from '../notes-format'

export interface ExtractedSlide {
  page: number
  extractedText: string
  png: Uint8Array
}

export interface ImportDeckRequest {
  rootPath: string
  course: string
  deckFileName: string
  pdfPath: string
  mode: CaptureMode
  slides: ExtractedSlide[]
}

export interface ImportDeckResult {
  coursePath: string
  notesPath: string
}
