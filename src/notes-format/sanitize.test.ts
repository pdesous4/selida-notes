import { describe, expect, it } from 'vitest'
import { sanitizeFileNamePart } from './sanitize'

describe('sanitizeFileNamePart', () => {
  it('leaves ordinary names untouched', () => {
    expect(sanitizeFileNamePart('CS101')).toBe('CS101')
    expect(sanitizeFileNamePart('Week 03 Lecture')).toBe('Week 03 Lecture')
  })

  it('replaces every Windows-forbidden character', () => {
    expect(sanitizeFileNamePart('Intro: Algorithms?*"<>|/')).toBe('Intro_ Algorithms_______')
  })

  it('replaces backslashes, since they are path separators on Windows', () => {
    expect(sanitizeFileNamePart('a\\b')).toBe('a_b')
  })

  it('strips trailing dots and spaces, which Windows silently drops', () => {
    expect(sanitizeFileNamePart('Notes...')).toBe('Notes')
    expect(sanitizeFileNamePart('Notes   ')).toBe('Notes')
  })

  it('falls back to an underscore for an empty or all-forbidden name', () => {
    expect(sanitizeFileNamePart('')).toBe('_')
    expect(sanitizeFileNamePart('???')).toBe('___')
    expect(sanitizeFileNamePart('   ')).toBe('_')
  })

  it('prefixes reserved Windows device names', () => {
    expect(sanitizeFileNamePart('CON')).toBe('_CON')
    expect(sanitizeFileNamePart('com1')).toBe('_com1')
    expect(sanitizeFileNamePart('LPT9')).toBe('_LPT9')
  })

  it('does not flag names that merely contain a reserved word', () => {
    expect(sanitizeFileNamePart('CONstitution')).toBe('CONstitution')
  })
})
