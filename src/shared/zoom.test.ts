import { describe, expect, it } from 'vitest'
import { savedZoomOrDefault, stepZoom, zoomPercentLabel } from './zoom'

describe('stepZoom', () => {
  it('moves one step up or down from 100%', () => {
    expect(stepZoom(1, 1)).toBe(1.1)
    expect(stepZoom(1, -1)).toBe(0.9)
    expect(stepZoom(1.1, 1)).toBe(1.25)
  })

  it('stays put at either end', () => {
    expect(stepZoom(2, 1)).toBe(2)
    expect(stepZoom(0.67, -1)).toBe(0.67)
  })

  it('moves a factor between steps to the nearest step in that direction', () => {
    expect(stepZoom(1.2, 1)).toBe(1.25)
    expect(stepZoom(1.2, -1)).toBe(1.1)
  })

  it('treats a factor a rounding error away from a step as that step', () => {
    expect(stepZoom(1.0999999, 1)).toBe(1.25)
    expect(stepZoom(0.9000001, -1)).toBe(0.8)
  })
})

describe('savedZoomOrDefault', () => {
  it('keeps a usable saved factor', () => {
    expect(savedZoomOrDefault(1.25)).toBe(1.25)
  })

  it('falls back to 100% for anything else', () => {
    expect(savedZoomOrDefault(undefined)).toBe(1)
    expect(savedZoomOrDefault('1.25')).toBe(1)
    expect(savedZoomOrDefault(Number.NaN)).toBe(1)
    expect(savedZoomOrDefault(0.1)).toBe(1)
    expect(savedZoomOrDefault(9)).toBe(1)
  })
})

describe('zoomPercentLabel', () => {
  it('rounds to a whole percent', () => {
    expect(zoomPercentLabel(1.1)).toBe('110%')
    expect(zoomPercentLabel(0.67)).toBe('67%')
  })
})
