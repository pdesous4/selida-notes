import { Node, mergeAttributes } from '@tiptap/core'

export interface SlideSectionAttrs {
  page: number
  fingerprint: string
  imagePath: string
  imageAlt: string
  imageUrl: string
  extractedText: string
  bookmarked: boolean
}

// Holds one slide's image and extracted text as fixed, non-editable
// attributes (never part of ProseMirror's editable content), plus the
// student's own notes as its actual editable content. Isolating so that
// selection/edits can't bleed across slide boundaries.
export const SlideSection = Node.create({
  name: 'slideSection',
  group: 'block',
  // Any block-level content (paragraphs, lists, tables, headings, math,
  // snipped images, ...) is allowed - this is the "rich" free-form notes
  // area, not just plain text.
  content: 'block+',
  isolating: true,
  defining: true,

  addAttributes() {
    return {
      page: { default: 0 },
      fingerprint: { default: '' },
      imagePath: { default: '' },
      imageAlt: { default: '' },
      imageUrl: { default: '' },
      extractedText: { default: '' },
      bookmarked: { default: false }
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
      [
        'div',
        { class: 'slide-section-toprow', contenteditable: 'false' },
        ['h2', { class: 'slide-section-heading' }, `Slide ${attrs.page}`],
        [
          'button',
          {
            type: 'button',
            class: 'slide-bookmark-toggle',
            'data-bookmark-toggle': '',
            'data-page': attrs.page,
            'aria-pressed': attrs.bookmarked ? 'true' : 'false',
            'aria-label': attrs.bookmarked ? 'Remove bookmark' : 'Bookmark this slide',
            title: attrs.bookmarked ? 'Remove bookmark' : 'Bookmark this slide'
          },
          attrs.bookmarked ? '★' : '☆'
        ]
      ],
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
            // New imports no longer pre-fill this - the image speaks for
            // itself, and the student snips in whatever text they want.
            // Still rendered for decks imported before this change, so
            // their saved extracted text isn't silently hidden.
            ...(attrs.extractedText.length > 0
              ? [
                  [
                    'blockquote',
                    { class: 'slide-section-quote', contenteditable: 'false' },
                    attrs.extractedText
                  ]
                ]
              : [])
          ]
        : []),
      ['div', { class: 'slide-section-notes' }, 0]
    ]
  }
})
