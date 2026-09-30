// One matching slide, found by searching every deck in the library (see
// src/main/search.ts). coursePath/notesPath/page are enough to jump
// straight to it - see App.tsx's handleOpenDeck.
export interface SearchResult {
  course: string
  coursePath: string
  deckName: string
  notesPath: string
  page: number
  snippet: string
}
