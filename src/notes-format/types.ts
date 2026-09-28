export interface SlideNote {
  page: number
  fingerprint: string
  imagePath: string
  imageAlt: string
  extractedText: string
  notes: string
}

export interface NotesDocument {
  version: 1
  course: string
  deck: string
  slides: SlideNote[]
}
