// One starred slide found while scanning the whole library (main/
// library-review.ts), vs. deck-scoped Review mode's plain page numbers -
// this needs to say which course and deck it came from too, the same way
// a search result does.
export interface LibraryBookmark {
  coursePath: string
  notesPath: string
  course: string
  deckName: string
  // The original deck file name (e.g. "Lecture 3.pdf"), not the display
  // name - needed to rebuild the slide image's asset path the same way
  // loadDeck does, since this scan has no editor instance to ask.
  deckFileName: string
  page: number
}
