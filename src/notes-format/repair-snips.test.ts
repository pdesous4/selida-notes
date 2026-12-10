import { describe, expect, it } from 'vitest'
import { repairBrokenSnips } from './repair-snips'

const DECK = 'Lecture 3'

describe('repairBrokenSnips', () => {
  it('leaves notes with nothing broken untouched', () => {
    const markdown =
      '## Slide 2\n\n![snip from slide 2](<assets/Lecture 3-snip-2-100.png>)\n\nNotes.'
    expect(repairBrokenSnips(markdown, DECK, ['Lecture 3-snip-2-100.png'])).toEqual({
      markdown,
      repaired: 0
    })
  })

  it('un-escapes an escaped snip line and brackets a path with a space', () => {
    const markdown = 'Before\n!\\[snip from slide 2\\](assets/Lecture 3-snip-2-100.png)\nAfter'
    const result = repairBrokenSnips(markdown, DECK, ['Lecture 3-snip-2-100.png'])
    expect(result.repaired).toBe(1)
    expect(result.markdown).toBe(
      'Before\n![snip from slide 2](<assets/Lecture 3-snip-2-100.png>)\nAfter'
    )
  })

  it('un-escapes Markdown escapes inside the path, such as underscores', () => {
    const markdown = '!\\[snip from slide 1\\](assets/week\\_03-snip-1-100.png)'
    const result = repairBrokenSnips(markdown, 'week_03', ['week_03-snip-1-100.png'])
    expect(result.markdown).toBe('![snip from slide 1](assets/week_03-snip-1-100.png)')
  })

  it('leaves an escaped line alone when its image no longer exists', () => {
    const markdown = '!\\[snip from slide 2\\](assets/Lecture 3-snip-2-100.png)'
    expect(repairBrokenSnips(markdown, DECK, []).repaired).toBe(0)
  })

  it('relinks a stripped line to the snip of that slide', () => {
    const result = repairBrokenSnips('snip from slide 4', DECK, [
      'Lecture 3-004.png',
      'Lecture 3-snip-4-100.png',
      'Lecture 3-snip-5-100.png'
    ])
    expect(result).toEqual({
      markdown: '![snip from slide 4](<assets/Lecture 3-snip-4-100.png>)',
      repaired: 1
    })
  })

  it('gives several stripped lines of one slide its snips oldest first', () => {
    const markdown = 'snip from slide 2\ntext\nsnip from slide 2'
    const result = repairBrokenSnips(markdown, DECK, [
      // Out of order, and a time with more digits sorts after, not before.
      'Lecture 3-snip-2-1000.png',
      'Lecture 3-snip-2-999.png'
    ])
    expect(result.markdown).toBe(
      '![snip from slide 2](<assets/Lecture 3-snip-2-999.png>)\ntext\n' +
        '![snip from slide 2](<assets/Lecture 3-snip-2-1000.png>)'
    )
  })

  it('never reuses a snip the notes already show, valid or just repaired', () => {
    const markdown = [
      '![snip from slide 2](<assets/Lecture 3-snip-2-100.png>)',
      '!\\[snip from slide 2\\](assets/Lecture 3-snip-2-200.png)',
      'snip from slide 2',
      'snip from slide 2'
    ].join('\n')
    const result = repairBrokenSnips(markdown, DECK, [
      'Lecture 3-snip-2-100.png',
      'Lecture 3-snip-2-200.png',
      'Lecture 3-snip-2-300.png'
    ])
    expect(result.repaired).toBe(2)
    expect(result.markdown.split('\n')).toEqual([
      '![snip from slide 2](<assets/Lecture 3-snip-2-100.png>)',
      '![snip from slide 2](<assets/Lecture 3-snip-2-200.png>)',
      '![snip from slide 2](<assets/Lecture 3-snip-2-300.png>)',
      // No snip left for this one, so it stays as text.
      'snip from slide 2'
    ])
  })

  it("ignores another deck's snips, even one whose name starts the same", () => {
    const result = repairBrokenSnips('snip from slide 1', 'Lecture', ['Lecture 3-snip-1-100.png'])
    expect(result.repaired).toBe(0)
  })

  it('leaves the phrase alone inside a sentence or a code block', () => {
    const markdown = [
      'I took a snip from slide 2 earlier',
      '```',
      'snip from slide 2',
      '!\\[snip from slide 2\\](assets/Lecture 3-snip-2-100.png)',
      '```'
    ].join('\n')
    const result = repairBrokenSnips(markdown, DECK, ['Lecture 3-snip-2-100.png'])
    expect(result).toEqual({ markdown, repaired: 0 })
  })

  it('keeps Windows line endings', () => {
    const result = repairBrokenSnips('a\r\nsnip from slide 2\r\nb', DECK, [
      'Lecture 3-snip-2-100.png'
    ])
    expect(result.markdown).toBe(
      'a\r\n![snip from slide 2](<assets/Lecture 3-snip-2-100.png>)\r\nb'
    )
  })
})
