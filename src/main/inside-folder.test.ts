import { describe, expect, it } from 'vitest'
import { join } from 'path'
import { isInsideFolder } from './inside-folder'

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
