import { useEditor, EditorContent } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import { useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { JSONContent, Editor } from '@tiptap/core'
import 'katex/dist/katex.min.css'
import { createNoteExtensions } from './tiptap/extensions'
import { currentSlideSectionPage, toggleBookmark } from './tiptap/navigate'
import { MathPrompt } from './MathPrompt'

interface NotesEditorProps {
  initialContent: JSONContent
  onReady: (editor: Editor) => void
  onChange: () => void
  onCursorSlideChange: (page: number) => void
}

// onMouseDown+preventDefault (rather than onClick) stops the button from
// ever taking DOM focus away from the editor in the first place - good
// practice for any ProseMirror-based menu.
//
// Separately: toggling a mark on a selected range leaves that range
// selected (normal, expected). But if the *next* thing the student does is
// a native cursor command like End or an arrow key - a completely ordinary
// "select some text, format it, keep typing" flow - it can silently delete
// the text they just formatted, reproducibly. Collapsing the selection to
// its own end right after the command avoids ever leaving that lingering
// range for a native key command to trip over.
function runOnMouseDown(editor: Editor, action: (editor: Editor) => void) {
  return (event: ReactMouseEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    action(editor)
    editor.commands.setTextSelection(editor.state.selection.to)
  }
}

export function NotesEditor({
  initialContent,
  onReady,
  onChange,
  onCursorSlideChange
}: NotesEditorProps): React.JSX.Element {
  const [mathPromptEditor, setMathPromptEditor] = useState<Editor | null>(null)

  const editor = useEditor({
    extensions: createNoteExtensions({ onOpenMathPrompt: setMathPromptEditor }),
    content: initialContent,
    onUpdate: onChange,
    onSelectionUpdate: ({ editor }) => {
      const page = currentSlideSectionPage(editor)
      if (page !== null) onCursorSlideChange(page)
    }
  })

  useEffect(() => {
    if (editor) onReady(editor)
  }, [editor, onReady])

  useEffect(() => {
    if (!editor) return
    function handleClick(event: MouseEvent): void {
      const toggle = (event.target as HTMLElement).closest<HTMLElement>('[data-bookmark-toggle]')
      if (!toggle || !editor) return
      toggleBookmark(editor, Number(toggle.dataset.page))
    }
    const dom = editor.view.dom
    dom.addEventListener('click', handleClick)
    return () => dom.removeEventListener('click', handleClick)
  }, [editor])

  return (
    <div className="notes-editor">
      {editor && (
        <BubbleMenu editor={editor} options={{ placement: 'top' }}>
          <div className="bubble-menu">
            <button
              type="button"
              aria-label="Bold"
              className="bubble-menu-button"
              onMouseDown={runOnMouseDown(editor, (editor) =>
                editor.chain().focus().toggleBold().run()
              )}
            >
              <strong>B</strong>
            </button>
            <button
              type="button"
              aria-label="Italic"
              className="bubble-menu-button"
              onMouseDown={runOnMouseDown(editor, (editor) =>
                editor.chain().focus().toggleItalic().run()
              )}
            >
              <em>I</em>
            </button>
            <button
              type="button"
              aria-label="Highlight"
              className="bubble-menu-button"
              onMouseDown={runOnMouseDown(editor, (editor) =>
                editor.chain().focus().toggleHighlight().run()
              )}
            >
              <mark>H</mark>
            </button>
          </div>
        </BubbleMenu>
      )}
      <div className="notes-editor-scroll">
        <EditorContent editor={editor} />
      </div>
      {mathPromptEditor && (
        <MathPrompt editor={mathPromptEditor} onClose={() => setMathPromptEditor(null)} />
      )}
    </div>
  )
}
