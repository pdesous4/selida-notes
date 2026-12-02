import { describe, expect, it } from 'vitest'
import { join } from 'path'
import {
  withDeckPage,
  renameDeckInPages,
  deleteDeckFromPages,
  renameCourseInPages,
  deleteCourseFromPages
} from './deck-pages'

const library = join('C:', 'Notes')
const cs = join(library, 'CS4451')
const math = join(library, 'MATH2001')
const lecture3 = join(cs, 'Lecture 3.md')
const lecture4 = join(cs, 'Lecture 4.md')
const week1 = join(math, 'Week 1.md')

describe('withDeckPage', () => {
  it('remembers a slide per deck, without touching other decks', () => {
    const pages = withDeckPage(withDeckPage({}, lecture3, 5), week1, 9)
    expect(withDeckPage(pages, lecture3, 12)).toEqual({ [lecture3]: 12, [week1]: 9 })
  })
})

describe('renameDeckInPages', () => {
  it('moves the remembered slide to the new file name', () => {
    const renamed = join(cs, 'Sorting.md')
    expect(renameDeckInPages({ [lecture3]: 5, [week1]: 9 }, lecture3, renamed)).toEqual({
      [renamed]: 5,
      [week1]: 9
    })
  })

  it('leaves the map alone for a deck with nothing remembered', () => {
    const pages = { [week1]: 9 }
    expect(renameDeckInPages(pages, lecture3, join(cs, 'Sorting.md'))).toBe(pages)
  })
})

describe('deleteDeckFromPages', () => {
  it('forgets only that deck', () => {
    expect(deleteDeckFromPages({ [lecture3]: 5, [week1]: 9 }, lecture3)).toEqual({ [week1]: 9 })
  })
})

describe('renameCourseInPages', () => {
  it('moves every deck in the course, and only that course', () => {
    const newCs = join(library, 'Algorithms')
    expect(renameCourseInPages({ [lecture3]: 5, [lecture4]: 2, [week1]: 9 }, cs, newCs)).toEqual({
      [join(newCs, 'Lecture 3.md')]: 5,
      [join(newCs, 'Lecture 4.md')]: 2,
      [week1]: 9
    })
  })

  it("doesn't touch a different course whose name starts the same way", () => {
    const cs2 = join(library, 'CS4451-old', 'Lecture 1.md')
    expect(renameCourseInPages({ [cs2]: 3 }, cs, join(library, 'Algorithms'))).toEqual({
      [cs2]: 3
    })
  })
})

describe('deleteCourseFromPages', () => {
  it('forgets every deck in the course, and only that course', () => {
    expect(deleteCourseFromPages({ [lecture3]: 5, [lecture4]: 2, [week1]: 9 }, cs)).toEqual({
      [week1]: 9
    })
  })
})
