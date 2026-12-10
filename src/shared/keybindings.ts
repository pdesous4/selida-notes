// The registry of app-wide keyboard shortcuts. Add an entry here to make a
// new action configurable - readers of this file (the main process, which
// seeds keybindings.json with these defaults, and the renderer, which
// resolves and matches against them) never need their own list of actions.
export interface KeybindingAction {
  id: string
  label: string
  defaultBinding: string
}

export const KEYBINDING_ACTIONS: KeybindingAction[] = [
  { id: 'nextSlide', label: 'Next slide', defaultBinding: 'Alt+ArrowRight' },
  { id: 'prevSlide', label: 'Previous slide', defaultBinding: 'Alt+ArrowLeft' },
  { id: 'toggleSnip', label: 'Toggle snip mode', defaultBinding: 'Alt+S' },
  { id: 'addFullSlide', label: 'Add full slide to notes', defaultBinding: 'Alt+F' },
  { id: 'toggleBookmark', label: 'Bookmark current slide', defaultBinding: 'Alt+B' },
  { id: 'toggleSlidePanel', label: 'Hide/show slide panel', defaultBinding: 'Alt+P' },
  { id: 'saveNow', label: 'Save now', defaultBinding: 'Ctrl+S' },
  { id: 'find', label: 'Find in notes', defaultBinding: 'Ctrl+F' }
]

// What a user's keybindings.json may contain: an action id mapped to a
// binding string like "Alt+ArrowRight". Partial - anything not overridden
// falls back to its default.
export type KeybindingOverrides = Partial<Record<string, string>>

export type ResolvedKeybindings = Record<string, string>

export function resolveKeybindings(overrides: KeybindingOverrides): ResolvedKeybindings {
  const resolved: ResolvedKeybindings = {}
  for (const action of KEYBINDING_ACTIONS) {
    resolved[action.id] = overrides[action.id] ?? action.defaultBinding
  }
  return resolved
}

// A binding string is one or more "+"-separated modifiers (Alt, Ctrl,
// Shift, Meta, case-insensitive) followed by a KeyboardEvent.key value,
// e.g. "Alt+ArrowRight" or "Shift+Ctrl+S".
export function matchesBinding(event: KeyboardEvent, binding: string): boolean {
  const parts = binding
    .split('+')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  if (parts.length === 0) return false

  const key = parts[parts.length - 1]
  const modifiers = new Set(parts.slice(0, -1).map((part) => part.toLowerCase()))

  return (
    event.key.toLowerCase() === key.toLowerCase() &&
    event.altKey === modifiers.has('alt') &&
    event.ctrlKey === modifiers.has('ctrl') &&
    event.shiftKey === modifiers.has('shift') &&
    event.metaKey === modifiers.has('meta')
  )
}
