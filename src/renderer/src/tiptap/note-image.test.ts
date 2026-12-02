import { describe, expect, it } from 'vitest'
import type { MarkdownLexerConfiguration, MarkdownToken } from '@tiptap/core'
import { NoteImage } from './note-image'

// The block tokenizer that turns an image line in the saved notes back into
// an image node. The e2e test (paste-drop-images.spec.ts) covers the full
// save-and-reopen round trip; these cover the line shapes it doesn't.
const tokenizer = NoteImage.config.markdownTokenizer!
const tokenize = (src: string): MarkdownToken | undefined | void =>
  tokenizer.tokenize(src, [], {} as MarkdownLexerConfiguration)
const start = tokenizer.start as (src: string) => number

describe('NoteImage markdown tokenizer', () => {
  it('reads an image line whose path has no spaces', () => {
    expect(tokenize('![snip from slide 2](assets/Week5-snip-2-1.png)\n\nmore')).toMatchObject({
      type: 'noteImage',
      raw: '![snip from slide 2](assets/Week5-snip-2-1.png)\n\n',
      text: 'snip from slide 2',
      href: 'assets/Week5-snip-2-1.png'
    })
  })

  it('reads an image line whose path is in <...> because it has spaces', () => {
    expect(tokenize('![image on slide 4](<assets/Lecture 3-image-4-1.jpg>)')).toMatchObject({
      text: 'image on slide 4',
      href: 'assets/Lecture 3-image-4-1.jpg'
    })
  })

  it('leaves an image in the middle of a line of text alone', () => {
    expect(tokenize('see ![diagram](assets/a.png) here')).toBeUndefined()
    expect(tokenize('![diagram](assets/a.png) and some words')).toBeUndefined()
    expect(start('see ![diagram](assets/a.png) here')).toBe(-1)
  })

  it('finds an image line that follows a paragraph line', () => {
    const src = 'A note above it.\n![snip from slide 1](assets/a.png)\n'
    expect(start(src)).toBe(src.indexOf('!['))
  })
})
