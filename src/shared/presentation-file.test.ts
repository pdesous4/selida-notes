import { describe, expect, it } from 'vitest'
import { isDeckFile, isPresentationFile, pdfFileNameFor } from './presentation-file'

describe('isPresentationFile', () => {
  it('accepts PowerPoint files in any case', () => {
    expect(isPresentationFile('C:\\Slides\\Week 3.pptx')).toBe(true)
    expect(isPresentationFile('C:\\Slides\\OLD.PPT')).toBe(true)
  })

  it('rejects PDFs and files without an extension', () => {
    expect(isPresentationFile('C:\\Slides\\Week 3.pdf')).toBe(false)
    expect(isPresentationFile('C:\\Slides\\pptx')).toBe(false)
    expect(isPresentationFile('C:\\Slides.pptx\\notes')).toBe(false)
  })
})

describe('pdfFileNameFor', () => {
  it('swaps the extension and drops the folder', () => {
    expect(pdfFileNameFor('C:\\Slides\\Week 3.pptx')).toBe('Week 3.pdf')
    expect(pdfFileNameFor('/home/a/Intro.v2.PPT')).toBe('Intro.v2.pdf')
  })
})

describe('isDeckFile', () => {
  it('accepts PDFs and PowerPoint files in any case', () => {
    expect(isDeckFile('C:\\Downloads\\Lecture 4.pdf')).toBe(true)
    expect(isDeckFile('C:\\Downloads\\LECTURE 4.PDF')).toBe(true)
    expect(isDeckFile('C:\\Downloads\\Week 3.pptx')).toBe(true)
    expect(isDeckFile('C:\\Downloads\\old.ppt')).toBe(true)
    // Dropped files are checked by name alone (File.name), with no folder.
    expect(isDeckFile('Lecture 4.pdf')).toBe(true)
  })

  it('rejects other files and paths without a file name', () => {
    expect(isDeckFile('C:\\Downloads\\photo.png')).toBe(false)
    expect(isDeckFile('C:\\Downloads\\notes.md')).toBe(false)
    expect(isDeckFile('C:\\Downloads\\pdf')).toBe(false)
    expect(isDeckFile('C:\\Slides.pdf\\notes')).toBe(false)
    expect(isDeckFile('')).toBe(false)
  })
})
