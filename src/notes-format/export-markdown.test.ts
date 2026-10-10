import { describe, expect, it } from 'vitest'
import type { NotesDocument } from './types'
import { exportDeckToMarkdown, exportCourseToMarkdown } from './export-markdown'

function sampleDoc(overrides: Partial<NotesDocument> = {}): NotesDocument {
  return {
    version: 1,
    course: 'CS101',
    deck: 'week03.pdf',
    mode: 'slide-by-slide',
    slides: [
      {
        page: 1,
        fingerprint: 'a1b2c3',
        imagePath: 'assets/week03-001.png',
        imageAlt: 'slide 1',
        extractedText: '',
        bookmarked: false,
        notes: 'My own notes about what the professor said.'
      }
    ],
    ...overrides
  }
}

describe('exportDeckToMarkdown', () => {
  it('titles the document with the course and deck name, extension stripped', () => {
    const markdown = exportDeckToMarkdown(sampleDoc())
    expect(markdown).toContain('# CS101 - week03\n')
  })

  it('prefixes image paths with ../ so they resolve from the exports/ subfolder', () => {
    const markdown = exportDeckToMarkdown(sampleDoc())
    expect(markdown).toContain('![slide 1](../assets/week03-001.png)')
  })

  it('includes the extracted-text quote when present', () => {
    const markdown = exportDeckToMarkdown(
      sampleDoc({
        slides: [
          {
            page: 1,
            fingerprint: 'a1b2c3',
            imagePath: 'assets/week03-001.png',
            imageAlt: 'slide 1',
            extractedText: 'Title slide',
            bookmarked: false,
            notes: ''
          }
        ]
      })
    )
    expect(markdown).toContain('> Title slide')
  })

  it('omits the quote entirely (not an empty ">") when there is no extracted text', () => {
    const markdown = exportDeckToMarkdown(sampleDoc())
    expect(markdown).not.toContain('>')
  })

  it('omits the image line for a no-header (continuous mode) slide', () => {
    const markdown = exportDeckToMarkdown(
      sampleDoc({
        mode: 'continuous',
        slides: [
          {
            page: 1,
            fingerprint: 'a1b2c3',
            imagePath: '',
            imageAlt: '',
            extractedText: '',
            bookmarked: false,
            notes: 'Typed notes only.'
          }
        ]
      })
    )
    expect(markdown).not.toContain('![')
    expect(markdown).toContain('Typed notes only.')
  })

  it('includes every slide, in order, each under its own heading', () => {
    const markdown = exportDeckToMarkdown(
      sampleDoc({
        slides: [
          {
            page: 1,
            fingerprint: 'a',
            imagePath: '',
            imageAlt: '',
            extractedText: '',
            bookmarked: false,
            notes: 'first'
          },
          {
            page: 2,
            fingerprint: 'b',
            imagePath: '',
            imageAlt: '',
            extractedText: '',
            bookmarked: false,
            notes: 'second'
          }
        ]
      })
    )
    const firstIndex = markdown.indexOf('## Slide 1')
    const secondIndex = markdown.indexOf('## Slide 2')
    expect(firstIndex).toBeGreaterThanOrEqual(0)
    expect(secondIndex).toBeGreaterThan(firstIndex)
  })

  it('never produces more than one consecutive blank line', () => {
    const markdown = exportDeckToMarkdown(sampleDoc())
    expect(markdown).not.toMatch(/\n{3,}/)
  })
})

describe('exportCourseToMarkdown', () => {
  it('concatenates every deck, each keeping its own title, separated by a divider', () => {
    const markdown = exportCourseToMarkdown([
      sampleDoc({ deck: 'week01.pdf' }),
      sampleDoc({ deck: 'week02.pdf' })
    ])
    expect(markdown).toContain('# CS101 - week01')
    expect(markdown).toContain('# CS101 - week02')
    expect(markdown).toContain('\n---\n')
    expect(markdown.indexOf('week01')).toBeLessThan(markdown.indexOf('week02'))
  })
})
