import { describe, expect, it } from 'vitest'
import type { NotesDocument } from './types'
import { computeFingerprint } from './fingerprint'
import { planDeckUpdate, appendUnmatchedNotesSlide } from './update-deck'

function sampleDoc(overrides: Partial<NotesDocument> = {}): NotesDocument {
  return {
    version: 1,
    course: 'CS101',
    deck: 'week03.pdf',
    mode: 'slide-by-slide',
    slides: [
      {
        page: 1,
        fingerprint: computeFingerprint('Intro'),
        imagePath: 'assets/week03-001.png',
        imageAlt: 'slide 1',
        extractedText: 'Intro',
        bookmarked: false,
        notes: 'Notes about the intro.'
      },
      {
        page: 2,
        fingerprint: computeFingerprint('Linear regression'),
        imagePath: 'assets/week03-002.png',
        imageAlt: 'slide 2',
        extractedText: 'Linear regression',
        bookmarked: true,
        notes: 'Important formula here.'
      }
    ],
    ...overrides
  }
}

describe('planDeckUpdate', () => {
  it('carries notes over to a slide with identical content even if its page number changed', () => {
    const plan = planDeckUpdate(sampleDoc(), [
      // Reordered - "Linear regression" used to be page 2, now it's page 1.
      { page: 1, extractedText: 'Linear regression' },
      { page: 2, extractedText: 'Intro' }
    ])

    const linearRegression = plan.slides.find((slide) => slide.page === 1)
    const intro = plan.slides.find((slide) => slide.page === 2)

    expect(linearRegression?.notes).toBe('Important formula here.')
    expect(linearRegression?.bookmarked).toBe(true)
    expect(linearRegression?.matched).toBe(true)
    expect(intro?.notes).toBe('Notes about the intro.')
    expect(intro?.matched).toBe(true)
  })

  it('leaves a genuinely new slide empty and unmatched', () => {
    const plan = planDeckUpdate(sampleDoc(), [
      { page: 1, extractedText: 'Intro' },
      { page: 2, extractedText: 'Linear regression' },
      { page: 3, extractedText: 'A brand new slide with new content' }
    ])

    const newSlide = plan.slides.find((slide) => slide.page === 3)
    expect(newSlide?.matched).toBe(false)
    expect(newSlide?.notes).toBe('')
    expect(newSlide?.bookmarked).toBe(false)
  })

  it('does not match on similar-but-not-identical text - no fuzzy matching', () => {
    const plan = planDeckUpdate(sampleDoc(), [
      { page: 1, extractedText: 'Intro.' }, // trailing period added
      { page: 2, extractedText: 'Linear regression' }
    ])

    const intro = plan.slides.find((slide) => slide.page === 1)
    expect(intro?.matched).toBe(false)
    expect(intro?.notes).toBe('')
  })

  it('reports an old slide as unmatched only when it had real notes worth preserving', () => {
    const doc = sampleDoc({
      slides: [
        {
          page: 1,
          fingerprint: computeFingerprint('Intro'),
          imagePath: 'assets/week03-001.png',
          imageAlt: 'slide 1',
          extractedText: 'Intro',
          bookmarked: false,
          notes: ''
        },
        {
          page: 2,
          fingerprint: computeFingerprint('Linear regression'),
          imagePath: 'assets/week03-002.png',
          imageAlt: 'slide 2',
          extractedText: 'Linear regression',
          bookmarked: false,
          notes: 'Important formula here.'
        }
      ]
    })

    // Both slides removed from the revised deck.
    const plan = planDeckUpdate(doc, [{ page: 1, extractedText: 'Something completely different' }])

    // The empty-notes old slide never shows up - nothing would be lost by
    // dropping it.
    expect(plan.unmatchedOldNotes).toEqual([{ page: 2, notes: 'Important formula here.' }])
  })

  it('carries over notes for every slide when nothing about the deck changed', () => {
    const doc = sampleDoc()
    const plan = planDeckUpdate(
      doc,
      doc.slides.map((slide) => ({ page: slide.page, extractedText: slide.extractedText }))
    )

    expect(plan.slides.every((slide) => slide.matched)).toBe(true)
    expect(plan.unmatchedOldNotes).toEqual([])
  })
})

describe('appendUnmatchedNotesSlide', () => {
  it('does nothing when there are no unmatched notes', () => {
    const slides = sampleDoc().slides
    expect(appendUnmatchedNotesSlide(slides, [])).toBe(slides)
  })

  it('appends exactly one extra slide no matter how many old slides are unmatched', () => {
    const slides = sampleDoc().slides
    const withUnmatched = appendUnmatchedNotesSlide(slides, [
      { page: 5, notes: 'Notes from old slide 5.' },
      { page: 12, notes: 'Notes from old slide 12.' }
    ])

    expect(withUnmatched).toHaveLength(slides.length + 1)
    const extra = withUnmatched[withUnmatched.length - 1]
    expect(extra.page).toBe(3) // one past the highest existing page (2)
    expect(extra.imagePath).toBe('')
    expect(extra.notes).toContain('Notes from old slide 5.')
    expect(extra.notes).toContain('Notes from old slide 12.')
    // Reserved for the slide's own heading - must never appear in notes text.
    expect(extra.notes).not.toMatch(/^##[^#]/m)
  })
})
