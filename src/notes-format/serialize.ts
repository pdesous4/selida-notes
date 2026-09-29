import type { NotesDocument, SlideNote } from './types'

function serializeSlide(slide: SlideNote): string {
  if (slide.imagePath === '') {
    return [
      `<!-- slide: page=${slide.page} fp="${slide.fingerprint}" noheader -->`,
      `## Slide ${slide.page}`,
      '',
      slide.notes
    ].join('\n')
  }

  const quoted = slide.extractedText
    .split('\n')
    .map((line) => (line.length > 0 ? `> ${line}` : '>'))
    .join('\n')

  const lines = [
    `<!-- slide: page=${slide.page} fp="${slide.fingerprint}" -->`,
    `## Slide ${slide.page}`,
    '',
    `![${slide.imageAlt}](${slide.imagePath})`,
    '',
    quoted,
    '',
    slide.notes
  ]

  return lines.join('\n')
}

export function serializeNotesDocument(doc: NotesDocument): string {
  const frontMatter = [
    '---',
    `selida: ${doc.version}`,
    `course: ${doc.course}`,
    `deck: ${doc.deck}`,
    `mode: ${doc.mode}`,
    '---'
  ].join('\n')

  const slides = doc.slides.map(serializeSlide).join('\n\n')

  return `${frontMatter}\n\n${slides}\n`
}
