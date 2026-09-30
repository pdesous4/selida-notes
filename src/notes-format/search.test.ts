import { describe, expect, it } from 'vitest'
import type { SlideNote } from './types'
import { searchSlides } from './search'

function sampleSlide(overrides: Partial<SlideNote> = {}): SlideNote {
  return {
    page: 1,
    fingerprint: 'a1b2c3',
    imagePath: '',
    imageAlt: '',
    extractedText: '',
    bookmarked: false,
    notes: '',
    ...overrides
  }
}

describe('searchSlides', () => {
  it("matches inside a slide's own typed notes", () => {
    const slides = [
      sampleSlide({ page: 3, notes: 'The professor mentioned gradient descent here.' })
    ]

    const matches = searchSlides(slides, 'gradient descent')

    expect(matches).toEqual([
      { page: 3, snippet: 'The professor mentioned gradient descent here.' }
    ])
  })

  it("matches inside the slide's pre-filled extracted text too", () => {
    const slides = [sampleSlide({ page: 7, extractedText: 'Linear Regression: Overview' })]

    const matches = searchSlides(slides, 'regression')

    expect(matches).toEqual([{ page: 7, snippet: 'Linear Regression: Overview' }])
  })

  it('is case-insensitive', () => {
    const slides = [sampleSlide({ notes: 'Backpropagation is just the chain rule.' })]

    expect(searchSlides(slides, 'BACKPROPAGATION')).toHaveLength(1)
  })

  it('returns one match per matching slide, skipping ones with no match', () => {
    const slides = [
      sampleSlide({ page: 1, notes: 'about cats' }),
      sampleSlide({ page: 2, notes: 'about dogs' }),
      sampleSlide({ page: 3, notes: 'also about cats' })
    ]

    const matches = searchSlides(slides, 'cats')

    expect(matches.map((match) => match.page)).toEqual([1, 3])
  })

  it('trims a long match down to a snippet with ellipses on the cut sides', () => {
    const notes = `${'a'.repeat(60)} needle ${'b'.repeat(60)}`
    const slides = [sampleSlide({ notes })]

    const [match] = searchSlides(slides, 'needle')

    expect(match.snippet.startsWith('…')).toBe(true)
    expect(match.snippet.endsWith('…')).toBe(true)
    expect(match.snippet).toContain('needle')
    expect(match.snippet.length).toBeLessThan(notes.length)
  })

  it('returns nothing for an empty or whitespace-only query', () => {
    const slides = [sampleSlide({ notes: 'anything at all' })]

    expect(searchSlides(slides, '')).toEqual([])
    expect(searchSlides(slides, '   ')).toEqual([])
  })

  it('returns nothing when there is no match', () => {
    const slides = [sampleSlide({ notes: 'about cats' })]

    expect(searchSlides(slides, 'dogs')).toEqual([])
  })
})
