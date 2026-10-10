import { Editor, type JSONContent } from '@tiptap/core'
import type { NotesDocument, SlideNote } from '../../../notes-format'
import { toAssetUrl } from '../../../shared/asset-url'
import { joinPath } from './join-path'
import { createNoteExtensions } from '../tiptap/extensions'
import type { SlideSectionAttrs } from '../tiptap/slide-section'
import type { NoteImageAttrs } from '../tiptap/note-image'

// A detached (unmounted) editor used purely to convert between Markdown
// text and TipTap's JSON doc shape for one slide's free-form notes - never
// shown on screen. Reused across calls (creating one is not free: it sets
// up the same schema, including KaTeX and table support, as the real
// editor). Shares createNoteExtensions with the real NotesEditor so both
// understand exactly the same set of node/mark types.
let converter: Editor | null = null
function getConverter(): Editor {
  if (!converter) {
    converter = new Editor({ extensions: createNoteExtensions() })
  }
  return converter
}

// noteImage's `path` (portable, relative to the course folder) is what's
// actually saved; `url` is an app-internal selida-asset:// URL resolved
// here, after parsing, since the generic Markdown parser has no idea what
// a "course path" is.
function fixNoteImageUrls(nodes: JSONContent[], coursePath: string): JSONContent[] {
  return nodes.map((node) => {
    if (node.type === 'noteImage') {
      const attrs = node.attrs as NoteImageAttrs
      return { ...node, attrs: { ...attrs, url: toAssetUrl(joinPath(coursePath, attrs.path)) } }
    }
    if (node.content) {
      return { ...node, content: fixNoteImageUrls(node.content, coursePath) }
    }
    return node
  })
}

function markdownToContentNodes(markdown: string, coursePath: string): JSONContent[] {
  const editor = getConverter()
  editor.commands.setContent(markdown, { contentType: 'markdown' })
  return fixNoteImageUrls(editor.getJSON().content ?? [], coursePath)
}

function contentNodesToMarkdown(nodes: JSONContent[]): string {
  const editor = getConverter()
  editor.commands.setContent({ type: 'doc', content: nodes })
  return editor.getMarkdown()
}

export function notesDocumentToEditorContent(doc: NotesDocument, coursePath: string): JSONContent {
  return {
    type: 'doc',
    content: doc.slides.map((slide) => ({
      type: 'slideSection',
      attrs: {
        page: slide.page,
        fingerprint: slide.fingerprint,
        imagePath: slide.imagePath,
        imageAlt: slide.imageAlt,
        imageUrl:
          slide.imagePath.length > 0 ? toAssetUrl(joinPath(coursePath, slide.imagePath)) : '',
        extractedText: slide.extractedText,
        bookmarked: slide.bookmarked
      } satisfies SlideSectionAttrs,
      content: markdownToContentNodes(slide.notes, coursePath)
    }))
  }
}

export function editorContentToNotesDocument(
  editor: Editor,
  course: string,
  deck: string,
  mode: NotesDocument['mode']
): NotesDocument {
  const json = editor.getJSON()

  const slides: SlideNote[] = (json.content ?? [])
    .filter((node) => node.type === 'slideSection')
    .map((node) => {
      const attrs = node.attrs as SlideSectionAttrs
      return {
        page: attrs.page,
        fingerprint: attrs.fingerprint,
        imagePath: attrs.imagePath,
        imageAlt: attrs.imageAlt,
        extractedText: attrs.extractedText,
        bookmarked: attrs.bookmarked,
        notes: contentNodesToMarkdown(node.content ?? [])
      }
    })

  return { version: 1, course, deck, mode, slides }
}
