// Repairs snip lines damaged by an old save bug (backlog item 35). Before
// that bug was fixed, an image line in the notes wasn't read back as an
// image, so saving again left it in one of two broken shapes:
//
//   A. Escaped:  !\[snip from slide 2\](assets/Lecture 3-snip-2-1733150000000.png)
//      The path is still there - it just needs un-escaping and, if it has a
//      space, writing as <path> so it's valid Markdown.
//   B. Stripped: snip from slide 2
//      Only the alt text survived, but the image is still in assets/ named
//      <deck>-snip-<slide>-<time>.png, so it can be relinked by deck and
//      slide. With several snips of one slide, broken lines take the unused
//      files oldest first - the order they were snipped in.
//
// Only lines that are entirely one of these shapes are touched, never lines
// inside a fenced code block, and a line is only repaired when the image it
// would point at exists, so ordinary text is left alone.

import { markdownImageDestination } from './image-destination'

export interface SnipRepairResult {
  markdown: string
  repaired: number
}

const ESCAPED_SNIP_LINE = /^!\\\[(snip from slide (\d+))\\\]\((.+)\)$/
const STRIPPED_SNIP_LINE = /^snip from slide (\d+)$/
const IMAGE_REFERENCE = /!\[[^\]]*\]\((<[^>]+>|[^)\s]+)\)/g
const FENCE = /^\s*(```|~~~)/

// Undoes Markdown backslash escapes ("\_" -> "_") in a path the old
// serializer escaped as if it were text.
function unescapeMarkdown(text: string): string {
  return text.replace(/\\([!-/:-@[-`{-~])/g, '$1')
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function imageLine(alt: string, path: string): string {
  return `![${alt}](${markdownImageDestination(path)})`
}

// deckBaseName is the deck's sanitized base name, as used in its asset file
// names; assetFileNames are the plain file names in the course's assets/.
export function repairBrokenSnips(
  markdown: string,
  deckBaseName: string,
  assetFileNames: readonly string[]
): SnipRepairResult {
  const lines = markdown.split('\n')
  const assets = new Set(assetFileNames)

  // Which lines are inside a fenced code block, so they're never touched.
  const inCode: boolean[] = []
  let fenced = false
  for (const line of lines) {
    const isFence = FENCE.test(line)
    inCode.push(fenced || isFence)
    if (isFence) fenced = !fenced
  }

  // Images the notes already point at, so shape B never reuses one.
  const used = new Set<string>()
  lines.forEach((line, i) => {
    if (inCode[i]) return
    for (const match of line.matchAll(IMAGE_REFERENCE)) {
      used.add(match[1].replace(/^<(.*)>$/, '$1'))
    }
  })

  let repaired = 0
  const fixed = lines.map((line) => ({ line, done: false }))

  // Shape A first, so the files those lines point at count as used.
  fixed.forEach((entry, i) => {
    if (inCode[i]) return
    const { text, ending } = splitEnding(entry.line)
    const match = ESCAPED_SNIP_LINE.exec(text)
    if (!match) return
    let path = unescapeMarkdown(match[3])
    path = path.replace(/^<(.*)>$/, '$1')
    if (!path.startsWith('assets/') || !assets.has(path.slice('assets/'.length))) return
    entry.line = imageLine(match[1], path) + ending
    entry.done = true
    used.add(path)
    repaired++
  })

  // Shape B: unused snips of each slide, oldest first.
  const snipName = new RegExp(`^${escapeRegExp(deckBaseName)}-snip-(\\d+)-(\\d+)\\.png$`)
  const unusedBySlide = new Map<number, string[]>()
  for (const name of [...assetFileNames].sort()) {
    const match = snipName.exec(name)
    if (!match || used.has(`assets/${name}`)) continue
    const slide = Number(match[1])
    const list = unusedBySlide.get(slide) ?? []
    list.push(name)
    unusedBySlide.set(slide, list)
  }
  for (const list of unusedBySlide.values()) {
    list.sort((a, b) => timeOf(a, snipName) - timeOf(b, snipName))
  }

  fixed.forEach((entry, i) => {
    if (inCode[i] || entry.done) return
    const { text, ending } = splitEnding(entry.line)
    const match = STRIPPED_SNIP_LINE.exec(text.trim())
    if (!match) return
    const name = unusedBySlide.get(Number(match[1]))?.shift()
    if (!name) return
    entry.line = imageLine(text.trim(), `assets/${name}`) + ending
    repaired++
  })

  return repaired === 0
    ? { markdown, repaired }
    : { markdown: fixed.map((entry) => entry.line).join('\n'), repaired }
}

function timeOf(name: string, pattern: RegExp): number {
  return Number(pattern.exec(name)?.[2] ?? 0)
}

// Keeps a Windows "\r" line ending out of the match and puts it back after.
function splitEnding(line: string): { text: string; ending: string } {
  return line.endsWith('\r')
    ? { text: line.slice(0, -1), ending: '\r' }
    : { text: line, ending: '' }
}
