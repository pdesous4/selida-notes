import { describe, expect, it } from 'vitest'
import { matchesBinding, resolveKeybindings } from './keybindings'

function key(
  key: string,
  modifiers: Partial<{ alt: boolean; ctrl: boolean; shift: boolean; meta: boolean }> = {}
): KeyboardEvent {
  return {
    key,
    altKey: modifiers.alt ?? false,
    ctrlKey: modifiers.ctrl ?? false,
    shiftKey: modifiers.shift ?? false,
    metaKey: modifiers.meta ?? false
  } as KeyboardEvent
}

describe('resolveKeybindings', () => {
  it('falls back to defaults when there are no overrides', () => {
    const resolved = resolveKeybindings({})
    expect(resolved.nextSlide).toBe('Alt+ArrowRight')
    expect(resolved.prevSlide).toBe('Alt+ArrowLeft')
  })

  it('lets an override replace one action without touching the others', () => {
    const resolved = resolveKeybindings({ nextSlide: 'Ctrl+ArrowDown' })
    expect(resolved.nextSlide).toBe('Ctrl+ArrowDown')
    expect(resolved.prevSlide).toBe('Alt+ArrowLeft')
  })

  it('ignores an override for an action that does not exist', () => {
    const resolved = resolveKeybindings({ notARealAction: 'Ctrl+Z' })
    expect(resolved.notARealAction).toBeUndefined()
  })
})

describe('matchesBinding', () => {
  it('matches a single-modifier binding', () => {
    expect(matchesBinding(key('ArrowRight', { alt: true }), 'Alt+ArrowRight')).toBe(true)
  })

  it('does not match when the modifier is missing', () => {
    expect(matchesBinding(key('ArrowRight'), 'Alt+ArrowRight')).toBe(false)
  })

  it('does not match when an extra modifier is held', () => {
    expect(matchesBinding(key('ArrowRight', { alt: true, shift: true }), 'Alt+ArrowRight')).toBe(
      false
    )
  })

  it('does not match a different key', () => {
    expect(matchesBinding(key('ArrowLeft', { alt: true }), 'Alt+ArrowRight')).toBe(false)
  })

  it('is case-insensitive on the key name', () => {
    expect(matchesBinding(key('s', { ctrl: true }), 'Ctrl+S')).toBe(true)
  })

  it('matches a multi-modifier binding', () => {
    expect(matchesBinding(key('s', { ctrl: true, shift: true }), 'Shift+Ctrl+S')).toBe(true)
  })
})
