import type { Editor } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'

// Moves the cursor into a slide section's notes, so typing continues right
// where the student left off after advancing the slide (spec.md slice 1,
// item 4). Scrolling happens via the editor DOM element id instead, since
// slides can also be advanced from the slide viewer, not just by clicking.
function findSlideSectionEnd(editor: Editor, page: number): number | null {
  let end: number | null = null

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'slideSection' && node.attrs.page === page) {
      end = pos + node.nodeSize
      return false
    }
    return true
  })

  return end
}

export function goToSlideSection(editor: Editor, page: number): void {
  const end = findSlideSectionEnd(editor, page)
  if (end === null) return

  const selection = TextSelection.near(editor.state.doc.resolve(end - 1), -1)
  editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView())
  editor.view.focus()
}
