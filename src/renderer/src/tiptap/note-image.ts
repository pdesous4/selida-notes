import { Node, mergeAttributes } from '@tiptap/core'

export interface NoteImageAttrs {
  path: string
  alt: string
  url: string
}

// A student-inserted snip (spec.md slice 1, item 5), as opposed to
// slideSection's own image which is a fixed attribute, never editable
// content. Persisted as a plain `![alt](path)` markdown line - see
// docs/notes-format.md - so it round-trips through the opaque notes text.
export const NoteImage = Node.create({
  name: 'noteImage',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      path: { default: '' },
      alt: { default: '' },
      url: { default: '' }
    }
  },

  parseHTML() {
    return [{ tag: 'img[data-note-image]' }]
  },

  renderHTML({ node }) {
    const attrs = node.attrs as NoteImageAttrs
    return [
      'img',
      mergeAttributes({
        'data-note-image': '',
        class: 'note-image',
        src: attrs.url,
        alt: attrs.alt
      })
    ]
  }
})
