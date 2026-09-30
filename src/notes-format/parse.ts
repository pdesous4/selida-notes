import type { CaptureMode, NotesDocument, SlideNote } from './types'

const FRONT_MATTER_RE = /^---\n([\s\S]*?)\n---\n/
// The third group captures the marker's optional trailing flag tokens
// (currently "noheader" and "bookmarked") as one blob, order-independent -
// see parseFlags below.
const SLIDE_MARKER_RE = /^<!-- slide: page=(\d+) fp="([^"]*)"((?: \w+)*) -->$/
const SLIDE_MARKER_GLOBAL_RE = /^<!-- slide: page=\d+ fp="[^"]*"(?: \w+)* -->$/gm
const HEADING_RE = /^## Slide \d+$/
const IMAGE_RE = /^!\[([^\]]*)\]\(([^)]*)\)$/

function parseFlags(rawFlags: string): Set<string> {
  return new Set(rawFlags.trim().split(/\s+/).filter(Boolean))
}

function parseFrontMatter(block: string): {
  version: 1
  course: string
  deck: string
  mode: CaptureMode
} {
  const fields = new Map<string, string>()
  for (const line of block.split('\n')) {
    const separatorIndex = line.indexOf(':')
    if (separatorIndex === -1) continue
    fields.set(line.slice(0, separatorIndex).trim(), line.slice(separatorIndex + 1).trim())
  }

  const version = Number(fields.get('selida'))
  if (version !== 1) {
    throw new Error(`Unsupported selida version: ${fields.get('selida')}`)
  }

  const course = fields.get('course')
  const deck = fields.get('deck')
  if (course === undefined || deck === undefined) {
    throw new Error('Front matter is missing course or deck')
  }

  // Older files predate this field - default to the mode they were always
  // written in.
  const mode: CaptureMode = fields.get('mode') === 'continuous' ? 'continuous' : 'slide-by-slide'

  return { version, course, deck, mode }
}

function parseSlideChunk(lines: string[]): SlideNote {
  const marker = lines[0]?.match(SLIDE_MARKER_RE)
  if (!marker) {
    throw new Error(`Expected a slide marker, got: ${lines[0]}`)
  }
  if (!lines[1] || !HEADING_RE.test(lines[1])) {
    throw new Error(`Expected a "## Slide N" heading, got: ${lines[1]}`)
  }

  const page = Number(marker[1])
  const fingerprint = marker[2]
  const flags = parseFlags(marker[3])
  const bookmarked = flags.has('bookmarked')

  if (flags.has('noheader')) {
    return {
      page,
      fingerprint,
      imagePath: '',
      imageAlt: '',
      extractedText: '',
      bookmarked,
      notes: lines.slice(3).join('\n')
    }
  }

  const image = lines[3]?.match(IMAGE_RE)
  if (!image) {
    throw new Error(`Expected an image line, got: ${lines[3]}`)
  }

  let i = 5
  const quoteLines: string[] = []
  while (i < lines.length && (lines[i] === '>' || lines[i].startsWith('> '))) {
    quoteLines.push(lines[i] === '>' ? '' : lines[i].slice(2))
    i++
  }
  i++ // skip the blank line separating the quote from the free-form notes

  return {
    page,
    fingerprint,
    imageAlt: image[1],
    imagePath: image[2],
    extractedText: quoteLines.join('\n'),
    bookmarked,
    notes: lines.slice(i).join('\n')
  }
}

export function parseNotesDocument(markdown: string): NotesDocument {
  const normalized = markdown.replace(/\r\n/g, '\n')

  const fmMatch = normalized.match(FRONT_MATTER_RE)
  if (!fmMatch) {
    throw new Error('Missing selida front matter')
  }
  const fm = parseFrontMatter(fmMatch[1])

  const rest = normalized.slice(fmMatch[0].length)
  const starts = [...rest.matchAll(SLIDE_MARKER_GLOBAL_RE)].map((m) => m.index ?? 0)

  const slides = starts.map((start, i) => {
    const end = i + 1 < starts.length ? starts[i + 1] : rest.length
    const raw = rest.slice(start, end).replace(/\n+$/, '')
    return parseSlideChunk(raw.split('\n'))
  })

  return { version: fm.version, course: fm.course, deck: fm.deck, mode: fm.mode, slides }
}
