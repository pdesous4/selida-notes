import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { TextSelection } from '@tiptap/pm/state'

interface SlideSectionLocation {
  pos: number
  node: ProseMirrorNode
}

function findSlideSection(editor: Editor, page: number): SlideSectionLocation | null {
  let found: SlideSectionLocation | null = null

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'slideSection' && node.attrs.page === page) {
      found = { pos, node }
      return false
    }
    return true
  })

  return found
}

// Moves the cursor into a slide section's notes, so typing continues right
// where the student left off after advancing the slide (spec.md slice 1,
// item 4). Scrolling happens via the editor DOM element id instead, since
// slides can also be advanced from the slide viewer, not just by clicking.
export function goToSlideSection(editor: Editor, page: number): void {
  const section = findSlideSection(editor, page)
  if (section === null) return

  const end = section.pos + section.node.nodeSize
  const selection = TextSelection.near(editor.state.doc.resolve(end - 1), -1)
  editor.view.dispatch(editor.state.tr.setSelection(selection))
  editor.view.focus()
  const sectionElement = editor.view.nodeDOM(section.pos)
  scrollToCursor(editor, sectionElement instanceof HTMLElement ? sectionElement : null)
}

// Scrolls the cursor into view the same way changing slides does, for a
// cursor placed some other way (e.g. by Find) - but only if it isn't
// comfortably on screen already, so stepping between nearby matches
// doesn't make the notes jump. Doesn't focus the editor, so focus can
// stay in the find bar.
export function revealSelection(editor: Editor): void {
  const { view } = editor
  const scroller = view.dom.closest<HTMLElement>('.notes-editor-scroll')
  if (scroller === null) return
  const cursor = view.coordsAtPos(view.state.selection.head)
  const box = scroller.getBoundingClientRect()
  const margin = box.height * 0.1
  if (cursor.top >= box.top + margin && cursor.bottom <= box.bottom - margin) return

  const { $from } = editor.state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === 'slideSection') {
      const sectionElement = editor.view.nodeDOM($from.before(depth))
      scrollToCursor(editor, sectionElement instanceof HTMLElement ? sectionElement : null)
      return
    }
  }
  scrollToCursor(editor, null)
}

// Gap kept between the pane's top edge and the section's "SLIDE N" label.
const SECTION_TOP_MARGIN = 12

// ProseMirror's own scrollIntoView only scrolls as little as possible, which
// leaves the cursor on the very top or bottom edge of the notes pane - easy
// to miss, so changing slides could look like nothing happened. So this
// aims to centre the cursor, with two limits:
//
// - The cursor sits at the end of the section, below the slide image, so
//   centring it alone pushed the section's own "SLIDE N" label off the top.
//   Scroll less if needed, so the label stays in view.
// - If the section is too tall for both to fit, the cursor wins - it's
//   where you're typing - but it's kept in the top three quarters of the
//   pane, not on the bottom edge.
function scrollToCursor(editor: Editor, section: HTMLElement | null): void {
  const { view } = editor
  const scroller = view.dom.closest<HTMLElement>('.notes-editor-scroll')
  if (scroller === null) return

  const cursor = view.coordsAtPos(view.state.selection.head)
  const box = scroller.getBoundingClientRect()
  const cursorMiddle = (cursor.top + cursor.bottom) / 2

  // How far to scroll down (negative scrolls up) to centre the cursor.
  let scrollBy = cursorMiddle - (box.top + box.height / 2)

  if (section !== null) {
    // The furthest down we can scroll with the section's top still visible.
    const keepLabelVisible = section.getBoundingClientRect().top - (box.top + SECTION_TOP_MARGIN)
    // The least we must scroll for the cursor to sit no lower than 3/4 down.
    const keepCursorVisible = cursor.bottom - (box.top + box.height * 0.75)
    if (scrollBy > keepLabelVisible) {
      scrollBy = Math.max(keepLabelVisible, keepCursorVisible)
    }
  }

  scroller.scrollTop += scrollBy
}

// Which slide section the cursor is currently inside, so the slide viewer
// can follow along as the student writes (rather than only moving the
// cursor the other way, from viewer navigation).
export function currentSlideSectionPage(editor: Editor): number | null {
  const { $from } = editor.state.selection

  for (let depth = $from.depth; depth >= 0; depth--) {
    const node = $from.node(depth)
    if (node.type.name === 'slideSection') {
      return node.attrs.page as number
    }
  }

  return null
}

// A snipped image is an atom with no text inside it, so once one becomes a
// section's last child there is no valid text position left at the end of
// the section - goToSlideSection's TextSelection.near would have to search
// past it (into a neighboring section) to find one. Call this right after
// inserting a snip so the next snip (or the next bit of typing) always has
// an empty paragraph to land in, same as a freshly-created section does.
export function ensureSlideSectionEndsWithParagraph(editor: Editor, page: number): void {
  const section = findSlideSection(editor, page)
  if (section === null) return
  if (section.node.lastChild?.type.name !== 'noteImage') return

  const insertPos = section.pos + section.node.nodeSize - 1
  editor.chain().insertContentAt(insertPos, { type: 'paragraph' }).run()
}

// Every bookmarked slide's page number, in deck order - the source Review
// mode (App.tsx) reads from, rather than keeping its own copy of something
// the editor's doc already tracks (the star button's own flag).
export function listBookmarkedPages(editor: Editor): number[] {
  const pages: number[] = []

  editor.state.doc.descendants((node) => {
    if (node.type.name === 'slideSection' && node.attrs.bookmarked) {
      pages.push(node.attrs.page as number)
    }
    return true
  })

  return pages
}

// Flips the bookmarked flag on a slide's section (the star button in its
// header). Doesn't move the cursor or focus the editor, since this is a
// click on a non-editable button, not a text edit.
export function toggleBookmark(editor: Editor, page: number): void {
  const section = findSlideSection(editor, page)
  if (section === null) return

  editor
    .chain()
    .command(({ tr }) => {
      tr.setNodeAttribute(section.pos, 'bookmarked', !section.node.attrs.bookmarked)
      return true
    })
    .run()
}
