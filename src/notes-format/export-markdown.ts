import type { NotesDocument, SlideNote } from './types'

// Writes exports into a dedicated exports/ subfolder (see
// main/export-writer.ts), one level deeper than the course folder the
// deck's own `assets/...` image paths are relative to - so every image
// reference here needs this prefix to still resolve from the export
// file's own location.
const ASSET_PATH_PREFIX = '../'

function stripExtension(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

function slideToMarkdown(slide: SlideNote): string {
  const lines: string[] = [`## Slide ${slide.page}`, '']

  if (slide.imagePath.length > 0) {
    lines.push(`![${slide.imageAlt}](${ASSET_PATH_PREFIX}${slide.imagePath})`, '')
  }

  if (slide.extractedText.length > 0) {
    const quoted = slide.extractedText
      .split('\n')
      .map((line) => (line.length > 0 ? `> ${line}` : '>'))
      .join('\n')
    lines.push(quoted, '')
  }

  if (slide.notes.trim().length > 0) {
    lines.push(slide.notes, '')
  }

  return lines.join('\n')
}

// A plain, readable Markdown document for printing or sharing - unlike the
// deck's own saved file, this drops the front matter and the `<!-- slide:
// ... -->` machine-readable markers (nothing reads an export back in), and
// skips a slide's quote/notes entirely if there's nothing in them rather
// than leaving an empty blockquote line, since this is meant to be read,
// not parsed.
export function exportDeckToMarkdown(doc: NotesDocument): string {
  const lines = [`# ${doc.course} - ${stripExtension(doc.deck)}`, '', '']
  for (const slide of doc.slides) {
    lines.push(slideToMarkdown(slide))
  }
  return `${lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()}\n`
}

// Concatenates every deck's export, each deck still getting its own `#`
// heading (repeating the course name is harmless - each section reads
// fine on its own) with a divider between decks.
export function exportCourseToMarkdown(decks: NotesDocument[]): string {
  return decks.map((doc) => exportDeckToMarkdown(doc)).join('\n---\n\n')
}
