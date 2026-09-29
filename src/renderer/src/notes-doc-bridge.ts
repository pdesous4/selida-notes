import type { JSONContent, Editor } from '@tiptap/core'
import type { NotesDocument, SlideNote } from '../../notes-format'
import { toAssetUrl } from '../../shared/asset-url'
import { joinPath } from './join-path'
import type { SlideSectionAttrs } from './tiptap/slide-section'
import type { NoteImageAttrs } from './tiptap/note-image'

const IMAGE_LINE_RE = /^!\[([^\]]*)\]\(([^)]*)\)$/

function textToContentNodes(text: string, coursePath: string): JSONContent[] {
  const lines = text.length > 0 ? text.split('\n') : ['']

  return lines.map((line) => {
    const image = line.match(IMAGE_LINE_RE)
    if (image) {
      const [, alt, path] = image
      return {
        type: 'noteImage',
        attrs: { path, alt, url: toAssetUrl(joinPath(coursePath, path)) } satisfies NoteImageAttrs
      }
    }

    return {
      type: 'paragraph',
      content: line.length > 0 ? [{ type: 'text', text: line }] : []
    }
  })
}

function paragraphText(paragraph: JSONContent): string {
  return (paragraph.content ?? []).map((textNode) => textNode.text ?? '').join('')
}

function slideSectionNotesText(slideSection: JSONContent): string {
  return (slideSection.content ?? [])
    .map((child) => {
      if (child.type === 'noteImage') {
        const attrs = child.attrs as NoteImageAttrs
        return `![${attrs.alt}](${attrs.path})`
      }
      return paragraphText(child)
    })
    .join('\n')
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
        extractedText: slide.extractedText
      } satisfies SlideSectionAttrs,
      content: textToContentNodes(slide.notes, coursePath)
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
        notes: slideSectionNotesText(node)
      }
    })

  return { version: 1, course, deck, mode, slides }
}
