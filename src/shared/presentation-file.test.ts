import { describe, expect, it } from 'vitest'
import { isPresentationFile, pdfFileNameFor } from './presentation-file'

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
