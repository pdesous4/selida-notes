import { Node, mergeAttributes } from '@tiptap/core'

export interface SlideSectionAttrs {
  page: number
  fingerprint: string
  imagePath: string
  imageAlt: string
  imageUrl: string
  extractedText: string
}

// Holds one slide's image and extracted text as fixed, non-editable
// attributes (never part of ProseMirror's editable content), plus the
// student's own notes as its actual editable content. Isolating so that
// selection/edits can't bleed across slide boundaries.
export const SlideSection = Node.create({
  name: 'slideSection',
  group: 'block',
  content: '(paragraph|noteImage)+',
  isolating: true,
  defining: true,

  addAttributes() {
    return {
      page: { default: 0 },
      fingerprint: { default: '' },
      imagePath: { default: '' },
      imageAlt: { default: '' },
      imageUrl: { default: '' },
      extractedText: { default: '' }
    }
  },

  parseHTML() {
    return [{ tag: 'section[data-slide-section]' }]
  },

  renderHTML({ HTMLAttributes, node }) {
    const attrs = node.attrs as SlideSectionAttrs
    // An empty imagePath means this slide's notes start with no pre-filled
    // header (continuous mode) - nothing to show until the student snips
    // something into it.
    const hasHeader = attrs.imagePath.length > 0

    return [
      'section',
      mergeAttributes(HTMLAttributes, {
        'data-slide-section': '',
        'data-page': attrs.page,
        id: `slide-section-${attrs.page}`
      }),
      ['h2', { class: 'slide-section-heading', contenteditable: 'false' }, `Slide ${attrs.page}`],
      ...(hasHeader
        ? [
            [
              'img',
              {
                class: 'slide-section-image',
                src: attrs.imageUrl,
                alt: attrs.imageAlt,
                contenteditable: 'false'
              }
            ],
            [
              'blockquote',
              { class: 'slide-section-quote', contenteditable: 'false' },
              attrs.extractedText.length > 0 ? attrs.extractedText : ' '
            ]
          ]
        : []),
      ['div', { class: 'slide-section-notes' }, 0]
    ]
  }
})
