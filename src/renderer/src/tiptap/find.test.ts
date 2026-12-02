import { describe, expect, it } from 'vitest'
import { getSchema, type JSONContent } from '@tiptap/core'
import { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { createNoteExtensions } from './extensions'
import { findMatches } from './find'

const schema = getSchema(createNoteExtensions())

function doc(...paragraphs: JSONContent[][]): ProseMirrorNode {
  return ProseMirrorNode.fromJSON(schema, {
    type: 'doc',
    content: paragraphs.map((content) => ({ type: 'paragraph', content }))
  })
}

const text = (value: string, marks?: string[]): JSONContent => ({
  type: 'text',
  text: value,
  ...(marks ? { marks: marks.map((type) => ({ type })) } : {})
})

// The text each match covers, to check positions without counting them.
function matchedText(node: ProseMirrorNode, query: string): string[] {
  return findMatches(node, query).map((match) => node.textBetween(match.from, match.to))
}

describe('findMatches', () => {
  it('finds every match, ignoring case', () => {
    const notes = doc([text('Pivot choice matters. A bad pivot is slow.')], [text('PIVOT again')])
    expect(matchedText(notes, 'pivot')).toEqual(['Pivot', 'pivot', 'PIVOT'])
  })

  it('matches across bold, italic and highlighted runs in one paragraph', () => {
    const notes = doc([text('merge '), text('so', ['bold']), text('rt', ['highlight'])])
    expect(matchedText(notes, 'merge sort')).toEqual(['merge sort'])
  })

  it('never matches across two paragraphs', () => {
    const notes = doc([text('ends with quick')], [text('sort starts here')])
    expect(findMatches(notes, 'quick sort')).toEqual([])
  })

  it('does not join the text on either side of an inline equation', () => {
    const notes = doc([text('big'), { type: 'inlineMath', attrs: { latex: 'O(n)' } }, text('oh')])
    expect(findMatches(notes, 'bigoh')).toEqual([])
    expect(matchedText(notes, 'oh')).toEqual(['oh'])
  })

  it('finds nothing for an empty or blank query', () => {
    const notes = doc([text('anything')])
    expect(findMatches(notes, '')).toEqual([])
    expect(findMatches(notes, '   ')).toEqual([])
  })

  it('does not overlap matches', () => {
    expect(matchedText(doc([text('aaaa')]), 'aa')).toEqual(['aa', 'aa'])
  })
})
