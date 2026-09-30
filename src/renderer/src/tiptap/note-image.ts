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
  },

  // `url` is an app-internal selida-asset:// URL, resolved from `path` at
  // load time (see fixNoteImageUrls in notes-doc-bridge.ts) - it never
  // belongs in the saved file, so only `path`/`alt` round-trip here.
  renderMarkdown(node) {
    const attrs = node.attrs as NoteImageAttrs | undefined
    return `![${attrs?.alt ?? ''}](${attrs?.path ?? ''})`
  },

  parseMarkdown(token) {
    const imageToken = token as { href?: string; text?: string }
    return {
      type: 'noteImage',
      attrs: { path: imageToken.href ?? '', alt: imageToken.text ?? '', url: '' }
    }
  }
})
