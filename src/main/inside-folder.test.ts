import { describe, expect, it } from 'vitest'
import { join, sep } from 'path'
import { isInsideFolder, isSameFolder } from './inside-folder'

const library = join('C:', 'Users', 'me', 'Notes')

describe('isInsideFolder', () => {
  it('accepts courses and decks inside the library', () => {
    expect(isInsideFolder(library, join(library, 'CS4451'))).toBe(true)
    expect(isInsideFolder(library, join(library, 'CS4451', 'Lecture 3.md'))).toBe(true)
  })

  it('accepts a folder whose name merely starts with two dots', () => {
    expect(isInsideFolder(library, join(library, '..hidden'))).toBe(true)
  })

  it('rejects the library itself and anything outside it', () => {
    expect(isInsideFolder(library, library)).toBe(false)
    expect(isInsideFolder(library, join('C:', 'Users', 'me'))).toBe(false)
    expect(isInsideFolder(library, join(library, '..', 'Other', 'file.md'))).toBe(false)
    expect(isInsideFolder(library, join('C:', 'Users', 'me', 'Notes2', 'x.md'))).toBe(false)
    expect(isInsideFolder(library, join('D:', 'Notes', 'CS4451'))).toBe(false)
  })
})

describe('isSameFolder', () => {
  it('matches the same folder, with or without a trailing separator', () => {
    expect(isSameFolder(library, library)).toBe(true)
    expect(isSameFolder(library, `${library}${sep}`)).toBe(true)
    expect(isSameFolder(library, join(library, 'CS4451', '..'))).toBe(true)
  })

  it('rejects a folder inside it or next to it', () => {
    expect(isSameFolder(library, join(library, 'CS4451'))).toBe(false)
    expect(isSameFolder(library, join('C:', 'Users', 'me', 'Notes2'))).toBe(false)
  })
})
