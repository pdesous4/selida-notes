import type { NotesDocument, SlideNote } from './types'
import { markdownImageDestination } from './image-destination'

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

// An image alone on its line, as the editor writes snips and pasted images:
// `![alt](path)`, or `![alt](<path>)` when the path has a space.
const IMAGE_LINE = /^(\s*)!\[([^\]\n]*)\]\((?:<([^>\n]*)>|([^)\s]*))\)(\s*)$/
const FENCE = /^\s*(```|~~~)/

// The student's notes, with each image line pointing at the course's
// assets from the export's own folder. Without this, snips and pasted
// images showed as broken in an export, since their `assets/...` paths are
// relative to the course folder. Only lines the editor wrote as images, and
// only paths into assets/, are touched - not image syntax quoted inside a
// fenced code block, and not links elsewhere.
function notesForExport(notes: string): string {
  let inFence = false
  return notes
    .split('\n')
    .map((line) => {
      if (FENCE.test(line)) {
        inFence = !inFence
        return line
      }
      if (inFence) return line
      const match = IMAGE_LINE.exec(line)
      if (!match) return line
      const [, indent, alt, bracketed, bare, trailing] = match
      const path = bracketed ?? bare
      if (!path.startsWith('assets/')) return line
      return `${indent}![${alt}](${markdownImageDestination(ASSET_PATH_PREFIX + path)})${trailing}`
    })
    .join('\n')
}

function slideToMarkdown(slide: SlideNote): string {
  const lines: string[] = [`## Slide ${slide.page}`, '']

  if (slide.imagePath.length > 0) {
    lines.push(
      `![${slide.imageAlt}](${markdownImageDestination(ASSET_PATH_PREFIX + slide.imagePath)})`,
      ''
    )
  }

  if (slide.extractedText.length > 0) {
    const quoted = slide.extractedText
      .split('\n')
      .map((line) => (line.length > 0 ? `> ${line}` : '>'))
      .join('\n')
    lines.push(quoted, '')
  }

  if (slide.notes.trim().length > 0) {
    lines.push(notesForExport(slide.notes), '')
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
