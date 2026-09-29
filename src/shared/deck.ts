export interface LastOpenedDeck {
  coursePath: string
  notesPath: string
}

// One deck already imported into a course, for the library switcher to
// list and let the student reopen.
export interface DeckSummary {
  coursePath: string
  notesPath: string
  deckName: string
}
