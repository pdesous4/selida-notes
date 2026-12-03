import { Node, mergeAttributes } from '@tiptap/core'
import { markdownImageDestination } from '../../../notes-format'

export interface NoteImageAttrs {
  path: string
  alt: string
  url: string
}

// `![alt](path)` or `![alt](<path>)` alone on its line. NOTE_IMAGE_LINE
// matches at the start of the remaining source; NOTE_IMAGE_LINE_START
// finds where the next such line begins, so a paragraph above it ends
// there rather than swallowing the image line.
const IMAGE_LINE_BODY = String.raw`!\[([^\]\n]*)\]\((?:<([^>\n]*)>|([^)\s]*))\)[ \t]*(?:\n+|$)`
const NOTE_IMAGE_LINE = new RegExp(`^${IMAGE_LINE_BODY}`)
const NOTE_IMAGE_LINE_START = new RegExp(`(^|\\n)${IMAGE_LINE_BODY}`)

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
    return `![${attrs?.alt ?? ''}](${markdownImageDestination(attrs?.path ?? '')})`
  },

  // A line that is nothing but an image becomes this node. Without its own
  // block tokenizer, Markdown reads `![alt](path)` as an inline image inside
  // a paragraph - a token this node never claimed - so on the next open
  // only the alt text came back and the link to the file was lost on the
  // following save. An image in the middle of a line of text is left alone.
  markdownTokenizer: {
    name: 'noteImage',
    level: 'block',
    start: (src: string) => {
      const match = NOTE_IMAGE_LINE_START.exec(src)
      return match ? match.index + match[1].length : -1
    },
    tokenize: (src: string) => {
      const match = NOTE_IMAGE_LINE.exec(src)
      if (!match) return undefined
      return { type: 'noteImage', raw: match[0], text: match[1], href: match[2] ?? match[3] }
    }
  },

  parseMarkdown(token) {
    const imageToken = token as { href?: string; text?: string }
    return {
      type: 'noteImage',
      attrs: { path: imageToken.href ?? '', alt: imageToken.text ?? '', url: '' }
    }
  }
})
