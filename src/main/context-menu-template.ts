import type { ContextMenuParams, MenuItemConstructorOptions } from 'electron'

// The right-click menu. Electron underlines misspelled words by default but
// shows no menu at all on right-click, so without this there was no way to
// act on a squiggle - no suggestions, no "Add to dictionary", not even
// Cut/Copy/Paste. Pure (Electron types only) so it's unit-tested on its own;
// context-menu.ts wires it to the real window.

export interface ContextMenuActions {
  replaceMisspelling: (word: string) => void
  addToDictionary: (word: string) => void
}

type MenuParams = Pick<
  ContextMenuParams,
  'misspelledWord' | 'dictionarySuggestions' | 'isEditable' | 'selectionText' | 'editFlags'
>

const MAX_SUGGESTIONS = 5

export function buildContextMenuTemplate(
  params: MenuParams,
  actions: ContextMenuActions
): MenuItemConstructorOptions[] {
  const items: MenuItemConstructorOptions[] = []

  if (params.isEditable && params.misspelledWord) {
    const suggestions = params.dictionarySuggestions.slice(0, MAX_SUGGESTIONS)
    if (suggestions.length === 0) {
      items.push({ label: 'No spelling suggestions', enabled: false })
    }
    for (const suggestion of suggestions) {
      items.push({ label: suggestion, click: () => actions.replaceMisspelling(suggestion) })
    }
    const word = params.misspelledWord
    items.push(
      { type: 'separator' },
      { label: `Add "${word}" to dictionary`, click: () => actions.addToDictionary(word) },
      { type: 'separator' }
    )
  }

  if (params.isEditable) {
    items.push(
      { role: 'cut', enabled: params.editFlags.canCut },
      { role: 'copy', enabled: params.editFlags.canCopy },
      { role: 'paste', enabled: params.editFlags.canPaste },
      { type: 'separator' },
      { role: 'selectAll', enabled: params.editFlags.canSelectAll }
    )
  } else if (params.selectionText.trim().length > 0) {
    items.push({ role: 'copy' })
  }

  return items
}
