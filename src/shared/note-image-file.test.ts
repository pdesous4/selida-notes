import { describe, expect, it } from 'vitest'
import {
  isSafeNoteImageFileName,
  MAX_NOTE_IMAGE_WIDTH,
  noteImageExtension,
  noteImageFileName,
  planNoteImageResize
} from './note-image-file'

describe('noteImageExtension', () => {
  it('maps the image types the notes accept', () => {
    expect(noteImageExtension('image/png')).toBe('png')
    expect(noteImageExtension('image/jpeg')).toBe('jpg')
    expect(noteImageExtension('image/gif')).toBe('gif')
    expect(noteImageExtension('image/webp')).toBe('webp')
  })

  it('rejects anything else', () => {
    expect(noteImageExtension('image/svg+xml')).toBeNull()
    expect(noteImageExtension('image/tiff')).toBeNull()
    expect(noteImageExtension('application/pdf')).toBeNull()
    expect(noteImageExtension('')).toBeNull()
  })
})

describe('planNoteImageResize', () => {
  it('keeps images up to the maximum width untouched', () => {
    expect(planNoteImageResize(MAX_NOTE_IMAGE_WIDTH, 1500, 'image/jpeg')).toEqual({ kind: 'keep' })
    expect(planNoteImageResize(800, 600, 'image/png')).toEqual({ kind: 'keep' })
  })

  it('scales a wide photo down to JPEG, keeping its aspect ratio', () => {
    expect(planNoteImageResize(4000, 3000, 'image/jpeg')).toEqual({
      kind: 'resize',
      width: MAX_NOTE_IMAGE_WIDTH,
      height: 1500,
      mimeType: 'image/jpeg',
      extension: 'jpg'
    })
    expect(planNoteImageResize(4000, 3000, 'image/webp')).toMatchObject({
      mimeType: 'image/jpeg',
      extension: 'jpg'
    })
  })

  it('keeps a wide screenshot as PNG, so text stays crisp', () => {
    expect(planNoteImageResize(3840, 2160, 'image/png')).toEqual({
      kind: 'resize',
      width: MAX_NOTE_IMAGE_WIDTH,
      height: 1125,
      mimeType: 'image/png',
      extension: 'png'
    })
  })

  it('never re-encodes a GIF, so animations survive', () => {
    expect(planNoteImageResize(4000, 3000, 'image/gif')).toEqual({ kind: 'keep' })
  })
})

describe('noteImageFileName', () => {
  it('follows the deck-kind-page-suffix pattern', () => {
    expect(noteImageFileName('Lecture 3', 'image', 4, '1733150000000', 'jpg')).toBe(
      'Lecture 3-image-4-1733150000000.jpg'
    )
    expect(noteImageFileName('Lecture 3', 'snip', 2, '1733150000000', 'png')).toBe(
      'Lecture 3-snip-2-1733150000000.png'
    )
  })

  it('produces names the main process accepts', () => {
    expect(isSafeNoteImageFileName(noteImageFileName('Week 5', 'image', 1, '1-2', 'webp'))).toBe(
      true
    )
  })
})

describe('isSafeNoteImageFileName', () => {
  it('accepts plain image file names', () => {
    expect(isSafeNoteImageFileName('Lecture 3-snip-2-1733150000000.png')).toBe(true)
    expect(isSafeNoteImageFileName('photo.JPEG')).toBe(true)
  })

  it('rejects anything that could leave the assets folder', () => {
    expect(isSafeNoteImageFileName('../notes.png')).toBe(false)
    expect(isSafeNoteImageFileName('..\\notes.png')).toBe(false)
    expect(isSafeNoteImageFileName('sub/dir.png')).toBe(false)
    expect(isSafeNoteImageFileName('C:image.png')).toBe(false)
  })

  it('rejects non-image extensions and odd names', () => {
    expect(isSafeNoteImageFileName('notes.md')).toBe(false)
    expect(isSafeNoteImageFileName('image.svg')).toBe(false)
    expect(isSafeNoteImageFileName('png')).toBe(false)
    expect(isSafeNoteImageFileName('.png')).toBe(false)
    expect(isSafeNoteImageFileName('')).toBe(false)
  })
})
