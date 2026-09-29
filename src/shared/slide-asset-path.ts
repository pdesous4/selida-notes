// The rendered PNG for every slide in a deck is always saved to `assets/`,
// regardless of capture mode - the slide viewer needs to show the whole
// deck even for slides whose notes section has no pre-filled header. Main
// (writing the files at import) and renderer (reading them back for the
// viewer pane) share this naming convention instead of relying on the
// notes file to record it.
export function slideAssetFileName(deckBaseName: string, page: number): string {
  return `${deckBaseName}-${String(page).padStart(3, '0')}.png`
}
