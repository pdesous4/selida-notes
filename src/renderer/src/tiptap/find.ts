import { Extension, type Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { revealSelection } from './navigate'

// Find in the open deck (Ctrl+F): highlights every match of the query in
// the student's notes and steps through them. Matches are decorations, so
// - like the active-section mark - they're never part of the document or
// the saved Markdown.

export interface FindMatch {
  from: number
  to: number
}

// Case-insensitive matches of `query` in the doc's text. A match can span
// bold, italic or highlighted runs within one paragraph, but never crosses
// from one paragraph (or list item, heading, ...) into the next. Inline
// non-text content such as an equation counts as one character that never
// matches, so text on either side of it isn't joined together.
export function findMatches(doc: ProseMirrorNode, query: string): FindMatch[] {
  const needle = query.toLowerCase()
  if (needle.trim().length === 0) return []

  const matches: FindMatch[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true

    // The block's text, and the document position of each of its characters.
    let text = ''
    const positions: number[] = []
    node.forEach((child, offset) => {
      const start = pos + 1 + offset
      if (child.isText) {
        const childText = child.text ?? ''
        for (let i = 0; i < childText.length; i++) positions.push(start + i)
        text += childText
      } else {
        positions.push(start)
        text += '\u0000'
      }
    })

    const haystack = text.toLowerCase()
    // toLowerCase can change a string's length for a few characters (e.g.
    // a dotted capital I), which would misalign the positions above - skip
    // matching in such a block rather than highlight the wrong text.
    if (haystack.length !== text.length) return false

    let index = haystack.indexOf(needle)
    while (index !== -1) {
      matches.push({ from: positions[index], to: positions[index + needle.length - 1] + 1 })
      index = haystack.indexOf(needle, index + needle.length)
    }
    return false
  })
  return matches
}

interface FindState {
  query: string
  matches: FindMatch[]
  // Index into matches of the one the student is on, or -1 if none.
  current: number
}

interface FindMeta {
  query?: string
  current?: number
}

const findKey = new PluginKey<FindState>('find')

const EMPTY: FindState = { query: '', matches: [], current: -1 }

export const Find = Extension.create({
  name: 'find',

  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: () => EMPTY,
          apply(tr, previous) {
            const meta = tr.getMeta(findKey) as FindMeta | undefined
            if (meta === undefined && !tr.docChanged) return previous

            const query = meta?.query ?? previous.query
            const matches =
              meta?.query !== undefined || tr.docChanged
                ? findMatches(tr.doc, query)
                : previous.matches
            const wanted = meta?.current ?? previous.current
            const current =
              matches.length === 0 ? -1 : Math.min(Math.max(wanted, 0), matches.length - 1)
            return { query, matches, current }
          }
        },
        props: {
          decorations(state) {
            const find = findKey.getState(state)
            if (!find || find.matches.length === 0) return null
            return DecorationSet.create(
              state.doc,
              find.matches.map((match, index) =>
                Decoration.inline(match.from, match.to, {
                  class: index === find.current ? 'find-match find-match-current' : 'find-match'
                })
              )
            )
          }
        }
      })
    ]
  }
})

export function getFindState(state: EditorState): FindState {
  return findKey.getState(state) ?? EMPTY
}

// Puts the cursor on a match and scrolls it into view. The cursor is
// collapsed to the end of the match rather than selecting it, so closing
// the find bar and typing never replaces the found text.
function goToMatch(editor: Editor, index: number): void {
  const match = getFindState(editor.state).matches[index]
  if (!match) return
  const tr = editor.state.tr
    .setSelection(TextSelection.create(editor.state.doc, match.to))
    .setMeta(findKey, { current: index } satisfies FindMeta)
  editor.view.dispatch(tr)
  revealSelection(editor)
}

// Sets the query and jumps to the first match at or after the cursor (so
// searching continues from where the student is, not from the top).
export function setFindQuery(editor: Editor, query: string): void {
  const cursor = editor.state.selection.from
  editor.view.dispatch(editor.state.tr.setMeta(findKey, { query, current: 0 } satisfies FindMeta))
  const { matches } = getFindState(editor.state)
  if (matches.length === 0) return
  const next = matches.findIndex((match) => match.to >= cursor)
  goToMatch(editor, next === -1 ? 0 : next)
}

// Steps to the next (1) or previous (-1) match, wrapping around.
export function stepFind(editor: Editor, direction: 1 | -1): void {
  const { matches, current } = getFindState(editor.state)
  if (matches.length === 0) return
  goToMatch(editor, (current + direction + matches.length) % matches.length)
}

export function clearFind(editor: Editor): void {
  editor.view.dispatch(editor.state.tr.setMeta(findKey, { query: '' } satisfies FindMeta))
}
