import { describe, expect, it, vi, type Mock } from 'vitest'
import type { EditFlags } from 'electron'
import { buildContextMenuTemplate } from './context-menu-template'

type MenuParams = Parameters<typeof buildContextMenuTemplate>[0]

const allowAll: EditFlags = {
  canUndo: true,
  canRedo: true,
  canCut: true,
  canCopy: true,
  canPaste: true,
  canDelete: true,
  canSelectAll: true,
  canEditRichly: true
}

function params(overrides: Partial<MenuParams> = {}): MenuParams {
  return {
    misspelledWord: '',
    dictionarySuggestions: [],
    isEditable: true,
    selectionText: '',
    editFlags: allowAll,
    ...overrides
  }
}

function actions(): { replaceMisspelling: Mock; addToDictionary: Mock } {
  return { replaceMisspelling: vi.fn(), addToDictionary: vi.fn() }
}

describe('buildContextMenuTemplate', () => {
  it('offers suggestions for a misspelled word, and replaces it on click', () => {
    const a = actions()
    const items = buildContextMenuTemplate(
      params({ misspelledWord: 'teh', dictionarySuggestions: ['the', 'tech'] }),
      a
    )
    expect(items[0].label).toBe('the')
    expect(items[1].label).toBe('tech')
    items[0].click?.({} as never, undefined, {} as never)
    expect(a.replaceMisspelling).toHaveBeenCalledWith('the')
  })

  it('adds the misspelled word to the dictionary', () => {
    const a = actions()
    const items = buildContextMenuTemplate(params({ misspelledWord: 'backprop' }), a)
    const add = items.find((item) => item.label === 'Add "backprop" to dictionary')
    add?.click?.({} as never, undefined, {} as never)
    expect(a.addToDictionary).toHaveBeenCalledWith('backprop')
  })

  it('says so when there are no suggestions', () => {
    const items = buildContextMenuTemplate(params({ misspelledWord: 'qwzx' }), actions())
    expect(items[0]).toEqual({ label: 'No spelling suggestions', enabled: false })
  })

  it('caps the number of suggestions', () => {
    const items = buildContextMenuTemplate(
      params({ misspelledWord: 'x', dictionarySuggestions: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }),
      actions()
    )
    expect(items.filter((item) => item.click && !item.label?.startsWith('Add'))).toHaveLength(5)
  })

  it('always has edit commands in editable text, enabled per the edit flags', () => {
    const items = buildContextMenuTemplate(
      params({ editFlags: { ...allowAll, canCut: false, canCopy: false } }),
      actions()
    )
    expect(items.map((item) => item.role).filter(Boolean)).toEqual([
      'cut',
      'copy',
      'paste',
      'selectAll'
    ])
    expect(items.find((item) => item.role === 'cut')?.enabled).toBe(false)
    expect(items.find((item) => item.role === 'paste')?.enabled).toBe(true)
  })

  it('offers only Copy for selected read-only text, and nothing otherwise', () => {
    expect(
      buildContextMenuTemplate(
        params({ isEditable: false, selectionText: 'slide text' }),
        actions()
      )
    ).toEqual([{ role: 'copy' }])
    expect(buildContextMenuTemplate(params({ isEditable: false }), actions())).toEqual([])
  })

  it('ignores a "misspelling" outside editable text', () => {
    const items = buildContextMenuTemplate(
      params({ isEditable: false, misspelledWord: 'teh', selectionText: 'teh' }),
      actions()
    )
    expect(items).toEqual([{ role: 'copy' }])
  })
})
