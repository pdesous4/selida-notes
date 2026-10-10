export interface LastOpenedDeck {
  coursePath: string
  notesPath: string
  // Which slide the student was on, so reopening the deck (an app restart,
  // or just going Home and back) returns there instead of always slide 1.
  // Absent for a freshly imported deck (nothing to remember yet) and for
  // records written before this field existed.
  page?: number
}

// One deck already imported into a course, for the library switcher to
// list and let the student reopen.
export interface DeckSummary {
  coursePath: string
  notesPath: string
  deckName: string
}
