import { describe, expect, it } from 'vitest'
import { computeFingerprint } from './fingerprint'

describe('computeFingerprint', () => {
  it('is deterministic for the same text', () => {
    expect(computeFingerprint('The mitochondria is the powerhouse of the cell.')).toBe(
      computeFingerprint('The mitochondria is the powerhouse of the cell.')
    )
  })

  it('is insensitive to whitespace differences', () => {
    expect(computeFingerprint('  Hello   world  ')).toBe(computeFingerprint('Hello world'))
    expect(computeFingerprint('Hello\nworld')).toBe(computeFingerprint('Hello world'))
  })

  it('differs for different text', () => {
    expect(computeFingerprint('Slide one content')).not.toBe(
      computeFingerprint('Slide two content')
    )
  })

  it('handles empty text', () => {
    expect(computeFingerprint('')).toBe(computeFingerprint(''))
  })

  it('always returns an 8-character lowercase hex string', () => {
    const fp = computeFingerprint('Some slide text with punctuation! And numbers 123.')
    expect(fp).toMatch(/^[0-9a-f]{8}$/)
  })
})
