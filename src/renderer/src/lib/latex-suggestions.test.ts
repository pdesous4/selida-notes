import { describe, expect, it } from 'vitest'
import {
  LATEX_COMMANDS,
  applyLatexCommand,
  filterLatexCommands,
  findCommandPrefix,
  nextPlaceholder,
  type LatexCommand
} from './latex-suggestions'

function byName(name: string): LatexCommand {
  const cmd = LATEX_COMMANDS.find((c) => c.name === name)
  if (!cmd) throw new Error(`no command ${name}`)
  return cmd
}

describe('findCommandPrefix', () => {
  it('finds a command being typed at the caret', () => {
    expect(findCommandPrefix('x + \\fr', 7)).toEqual({ start: 4, query: 'fr' })
  })

  it('finds a lone backslash with an empty query', () => {
    expect(findCommandPrefix('a\\', 2)).toEqual({ start: 1, query: '' })
  })

  it('only looks at text before the caret', () => {
    expect(findCommandPrefix('\\frac', 3)).toEqual({ start: 0, query: 'fr' })
  })

  it('returns null when the caret is not after a command', () => {
    expect(findCommandPrefix('x + y', 5)).toBeNull()
    expect(findCommandPrefix('\\frac{a', 7)).toBeNull()
    expect(findCommandPrefix('\\alpha ', 7)).toBeNull()
  })

  it('ignores letters after a LaTeX line break', () => {
    expect(findCommandPrefix('a \\\\ b', 6)).toBeNull()
    expect(findCommandPrefix('a \\\\b', 5)).toBeNull()
  })

  it('treats an odd run of backslashes as a command', () => {
    expect(findCommandPrefix('\\\\\\al', 5)).toEqual({ start: 2, query: 'al' })
  })
})

describe('filterLatexCommands', () => {
  it('puts prefix matches first, in list order', () => {
    const names = filterLatexCommands('fr').map((c) => c.name)
    expect(names[0]).toBe('frac')
  })

  it('prefers an exact match over longer ones', () => {
    const names = filterLatexCommands('in').map((c) => c.name)
    expect(names[0]).toBe('in')
    expect(names).toContain('int')
    expect(names).toContain('infty')
  })

  it('prefers exact case, but still matches other case', () => {
    expect(filterLatexCommands('Delta')[0].name).toBe('Delta')
    expect(filterLatexCommands('delta')[0].name).toBe('delta')
    expect(filterLatexCommands('Del').map((c) => c.name)).toEqual(['Delta', 'delta'])
  })

  it('falls back to substring matches after prefix matches', () => {
    const names = filterLatexCommands('arrow').map((c) => c.name)
    expect(names).toEqual(['rightarrow', 'leftarrow', 'Rightarrow', 'Leftrightarrow'])
  })

  it('matches commands whose name has non-letters', () => {
    expect(filterLatexCommands('begin').map((c) => c.name)).toEqual([
      'begin{pmatrix}',
      'begin{cases}'
    ])
  })

  it('caps the number of results', () => {
    expect(filterLatexCommands('')).toHaveLength(8)
    expect(filterLatexCommands('', LATEX_COMMANDS, 3)).toHaveLength(3)
  })

  it('returns nothing for an unknown command', () => {
    expect(filterLatexCommands('zzz')).toEqual([])
  })
})

describe('applyLatexCommand', () => {
  it('replaces the typed prefix and puts the caret in the first brace', () => {
    const text = 'x = \\fr'
    const result = applyLatexCommand(text, { start: 4, query: 'fr' }, 7, byName('frac'))
    expect(result.text).toBe('x = \\frac{}{}')
    expect(result.caret).toBe('x = \\frac{'.length)
  })

  it('keeps text after the caret', () => {
    const text = '\\sq + 1'
    const result = applyLatexCommand(text, { start: 0, query: 'sq' }, 3, byName('sqrt'))
    expect(result.text).toBe('\\sqrt{} + 1')
    expect(result.caret).toBe(6)
  })

  it('puts the caret after a bare symbol', () => {
    const result = applyLatexCommand('\\al', { start: 0, query: 'al' }, 3, byName('alpha'))
    expect(result).toEqual({ text: '\\alpha', caret: 6 })
  })

  it('adds a space before letters that follow a bare symbol', () => {
    const result = applyLatexCommand('\\alx', { start: 0, query: 'al' }, 3, byName('alpha'))
    expect(result).toEqual({ text: '\\alpha x', caret: 7 })
  })

  it('puts the caret in the gap of a brace-less pair', () => {
    const result = applyLatexCommand('\\left', { start: 0, query: 'left' }, 5, byName('left('))
    expect(result.text).toBe('\\left(  \\right)')
    expect(result.caret).toBe('\\left( '.length)
  })

  it('puts the caret inside an environment', () => {
    const result = applyLatexCommand('\\beg', { start: 0, query: 'beg' }, 4, byName('begin{cases}'))
    expect(result.text).toBe('\\begin{cases}  \\end{cases}')
    expect(result.caret).toBe('\\begin{cases} '.length)
  })
})

describe('nextPlaceholder', () => {
  it('jumps from one empty brace pair to the next', () => {
    // caret inside the first {} of "\frac{}{}"
    expect(nextPlaceholder('\\frac{}{}', 6)).toBe(8)
  })

  it('skips filled braces', () => {
    expect(nextPlaceholder('\\frac{a}{}', 7)).toBe(9)
  })

  it('returns null when no empty braces remain', () => {
    expect(nextPlaceholder('\\frac{a}{}', 9)).toBeNull()
    expect(nextPlaceholder('x^2', 0)).toBeNull()
  })
})
