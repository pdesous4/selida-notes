import { describe, expect, it } from 'vitest'
import type { NotesDocument } from './types'
import { serializeNotesDocument } from './serialize'
import { parseNotesDocument } from './parse'

function sampleDoc(overrides: Partial<NotesDocument> = {}): NotesDocument {
  return {
    version: 1,
    course: 'CS101',
    deck: 'week03.pdf',
    mode: 'slide-by-slide',
    slides: [
      {
        page: 5,
        fingerprint: 'a1b2c3',
        imagePath: 'assets/week03-005.png',
        imageAlt: 'slide 5',
        extractedText: 'Text extracted from the slide, as a quote block.',
        bookmarked: false,
        notes: 'My own notes about what the professor said.'
      }
    ],
    ...overrides
  }
}

describe('serializeNotesDocument', () => {
  it('matches the documented schema sketch', () => {
    const markdown = serializeNotesDocument(sampleDoc())

    expect(markdown).toBe(
      [
        '---',
        'selida: 1',
        'course: CS101',
        'deck: week03.pdf',
        'mode: slide-by-slide',
        '---',
        '',
        '<!-- slide: page=5 fp="a1b2c3" -->',
        '## Slide 5',
        '',
        '![slide 5](assets/week03-005.png)',
        '',
        '> Text extracted from the slide, as a quote block.',
        '',
        'My own notes about what the professor said.',
        ''
      ].join('\n')
    )
  })
})

describe('parseNotesDocument + serializeNotesDocument round-trip', () => {
  it('round-trips a single slide with notes', () => {
    const doc = sampleDoc()
    expect(parseNotesDocument(serializeNotesDocument(doc))).toEqual(doc)
  })

  it('round-trips a slide with no notes yet', () => {
    const doc = sampleDoc({
      slides: [
        {
          page: 1,
          fingerprint: 'deadbeef',
          imagePath: 'assets/week03-001.png',
          imageAlt: 'slide 1',
          extractedText: 'Title slide',
          bookmarked: false,
          notes: ''
        }
      ]
    })
    expect(parseNotesDocument(serializeNotesDocument(doc))).toEqual(doc)
  })

  it('round-trips a slide with no extracted text', () => {
    const doc = sampleDoc({
      slides: [
        {
          page: 2,
          fingerprint: 'cafef00d',
          imagePath: 'assets/week03-002.png',
          imageAlt: 'slide 2',
          extractedText: '',
          bookmarked: false,
          notes: 'A diagram-only slide.'
        }
      ]
    })
    expect(parseNotesDocument(serializeNotesDocument(doc))).toEqual(doc)
  })

  it('round-trips multi-line extracted text and notes', () => {
    const doc = sampleDoc({
      slides: [
        {
          page: 3,
          fingerprint: '12345678',
          imagePath: 'assets/week03-003.png',
          imageAlt: 'slide 3',
          extractedText: 'First bullet\nSecond bullet\nThird bullet',
          bookmarked: false,
          notes: 'The professor emphasized this.\n\nAsked a question about edge cases.'
        }
      ]
    })
    expect(parseNotesDocument(serializeNotesDocument(doc))).toEqual(doc)
  })

  it('round-trips multiple slides in order', () => {
    const doc = sampleDoc({
      slides: [
        {
          page: 1,
          fingerprint: 'aaaaaaaa',
          imagePath: 'assets/week03-001.png',
          imageAlt: 'slide 1',
          extractedText: 'Intro',
          bookmarked: false,
          notes: ''
        },
        {
          page: 2,
          fingerprint: 'bbbbbbbb',
          imagePath: 'assets/week03-002.png',
          imageAlt: 'slide 2',
          extractedText: 'Details',
          bookmarked: false,
          notes: 'Some notes here.'
        },
        {
          page: 3,
          fingerprint: 'cccccccc',
          imagePath: 'assets/week03-003.png',
          imageAlt: 'slide 3',
          extractedText: 'Summary',
          bookmarked: false,
          notes: 'Final thoughts.'
        }
      ]
    })
    expect(parseNotesDocument(serializeNotesDocument(doc))).toEqual(doc)
  })

  it('round-trips a continuous-mode doc with an empty (no-header) slide', () => {
    const doc = sampleDoc({
      mode: 'continuous',
      slides: [
        {
          page: 1,
          fingerprint: 'aaaaaaaa',
          imagePath: '',
          imageAlt: '',
          extractedText: '',
          bookmarked: false,
          notes: ''
        }
      ]
    })
    expect(parseNotesDocument(serializeNotesDocument(doc))).toEqual(doc)
  })

  it('round-trips a no-header slide once the student has snipped something into it', () => {
    const doc = sampleDoc({
      mode: 'continuous',
      slides: [
        {
          page: 1,
          fingerprint: 'aaaaaaaa',
          imagePath: '',
          imageAlt: '',
          extractedText: '',
          bookmarked: false,
          notes: '![snip from slide 1](assets/week03-snip-1.png)'
        }
      ]
    })
    expect(parseNotesDocument(serializeNotesDocument(doc))).toEqual(doc)
  })

  it('mixes filled and no-header slides in one doc', () => {
    const doc = sampleDoc({
      mode: 'continuous',
      slides: [
        {
          page: 1,
          fingerprint: 'aaaaaaaa',
          imagePath: '',
          imageAlt: '',
          extractedText: '',
          bookmarked: false,
          notes: ''
        },
        {
          page: 2,
          fingerprint: 'bbbbbbbb',
          imagePath: 'assets/week03-002.png',
          imageAlt: 'slide 2',
          extractedText: 'Details',
          bookmarked: false,
          notes: 'Some notes here.'
        }
      ]
    })
    expect(parseNotesDocument(serializeNotesDocument(doc))).toEqual(doc)
  })

  it('round-trips a bookmarked, filled slide', () => {
    const doc = sampleDoc({
      slides: [
        {
          page: 5,
          fingerprint: 'a1b2c3',
          imagePath: 'assets/week03-005.png',
          imageAlt: 'slide 5',
          extractedText: 'Text extracted from the slide, as a quote block.',
          bookmarked: true,
          notes: 'My own notes about what the professor said.'
        }
      ]
    })
    const markdown = serializeNotesDocument(doc)
    expect(markdown).toContain('<!-- slide: page=5 fp="a1b2c3" bookmarked -->')
    expect(parseNotesDocument(markdown)).toEqual(doc)
  })

  it('round-trips a bookmarked, no-header slide', () => {
    const doc = sampleDoc({
      mode: 'continuous',
      slides: [
        {
          page: 1,
          fingerprint: 'aaaaaaaa',
          imagePath: '',
          imageAlt: '',
          extractedText: '',
          bookmarked: true,
          notes: ''
        }
      ]
    })
    const markdown = serializeNotesDocument(doc)
    expect(markdown).toContain('<!-- slide: page=1 fp="aaaaaaaa" noheader bookmarked -->')
    expect(parseNotesDocument(markdown)).toEqual(doc)
  })

  it('recognizes marker flags regardless of order', () => {
    const markdown = [
      '---',
      'selida: 1',
      'course: CS101',
      'deck: week03.pdf',
      'mode: continuous',
      '---',
      '',
      '<!-- slide: page=1 fp="aaaaaaaa" bookmarked noheader -->',
      '## Slide 1',
      '',
      ''
    ].join('\n')

    const doc = parseNotesDocument(markdown)
    expect(doc.slides[0].bookmarked).toBe(true)
    expect(doc.slides[0].imagePath).toBe('')
  })

  it('defaults mode to slide-by-slide for files written before the mode field existed', () => {
    const markdown = [
      '---',
      'selida: 1',
      'course: CS101',
      'deck: week03.pdf',
      '---',
      '',
      '<!-- slide: page=5 fp="a1b2c3" -->',
      '## Slide 5',
      '',
      '![slide 5](assets/week03-005.png)',
      '',
      '> Text extracted from the slide, as a quote block.',
      '',
      'My own notes about what the professor said.',
      ''
    ].join('\n')

    expect(parseNotesDocument(markdown).mode).toBe('slide-by-slide')
  })

  it('throws on unsupported or missing front matter', () => {
    expect(() => parseNotesDocument('no front matter here')).toThrow()
    expect(() => parseNotesDocument('---\nselida: 2\ncourse: X\ndeck: Y\n---\n')).toThrow()
  })
})
