import type { SlideNote } from './types'

export interface SlideMatch {
  page: number
  snippet: string
}

const SNIPPET_RADIUS = 40

// Finds slides whose notes or extracted slide text contain the query
// (plain, case-insensitive substring match - no stemming or fuzzy
// matching), with a short surrounding snippet for display. Pure and
// file-format-only, so it's testable the same way as parse/serialize -
// the actual file-system walk lives in src/main/search.ts instead.
export function searchSlides(slides: SlideNote[], query: string): SlideMatch[] {
  const needle = query.trim().toLowerCase()
  if (needle.length === 0) return []

  const matches: SlideMatch[] = []

  for (const slide of slides) {
    const haystack = `${slide.extractedText}\n${slide.notes}`
    const index = haystack.toLowerCase().indexOf(needle)
    if (index === -1) continue

    matches.push({ page: slide.page, snippet: snippetAround(haystack, index, needle.length) })
  }

  return matches
}

function snippetAround(text: string, matchIndex: number, matchLength: number): string {
  const start = Math.max(0, matchIndex - SNIPPET_RADIUS)
  const end = Math.min(text.length, matchIndex + matchLength + SNIPPET_RADIUS)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < text.length ? '…' : ''

  // The extractedText/notes join above can put the match right at a
  // newline boundary - collapse whitespace so the snippet reads as one
  // line instead of visibly breaking mid-sentence.
  const middle = text.slice(start, end).replace(/\s+/g, ' ').trim()
  return `${prefix}${middle}${suffix}`
}
