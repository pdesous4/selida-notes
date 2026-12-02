import { useEditor, EditorContent } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import { useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { JSONContent, Editor } from '@tiptap/core'
import 'katex/dist/katex.min.css'
import { createNoteExtensions } from '../tiptap/extensions'
import { currentSlideSectionPage, toggleBookmark } from '../tiptap/navigate'
import { MathEditorPopover } from './MathEditorPopover'
import { FindBar } from './FindBar'
import { setInsertImagesHandler } from '../tiptap/image-input'
import type { MathEditRequest } from '../tiptap/math-editing'

interface NotesEditorProps {
  initialContent: JSONContent
  onReady: (editor: Editor) => void
  onChange: () => void
  onCursorSlideChange: (page: number) => void
  onInsertImages: (files: File[]) => void
  // 0 while the find bar is closed; App bumps it each time the find
  // shortcut is pressed (see FindBar's focusRequest).
  findRequest: number
  onCloseFind: () => void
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

// One entry per bubble menu button - add a new one here rather than a new
// <button> below, so it automatically gets the same mousedown/selection
// handling (and its safety fix above) as the rest.
const BUBBLE_MENU_BUTTONS: {
  label: string
  icon: React.ReactNode
  action: (editor: Editor) => void
}[] = [
  {
    label: 'Bold',
    icon: <strong>B</strong>,
    action: (editor) => editor.chain().focus().toggleBold().run()
  },
  {
    label: 'Italic',
    icon: <em>I</em>,
    action: (editor) => editor.chain().focus().toggleItalic().run()
  },
  {
    label: 'Highlight',
    icon: <mark>H</mark>,
    action: (editor) => editor.chain().focus().toggleHighlight().run()
  }
]

export function NotesEditor({
  initialContent,
  onReady,
  onChange,
  onCursorSlideChange,
  onInsertImages,
  findRequest,
  onCloseFind
}: NotesEditorProps): React.JSX.Element {
  const [mathRequest, setMathRequest] = useState<MathEditRequest | null>(null)

  const editor = useEditor({
    extensions: createNoteExtensions({ onOpenMathEditor: setMathRequest }),
    content: initialContent,
    onUpdate: onChange,
    onSelectionUpdate: ({ editor }) => {
      const page = currentSlideSectionPage(editor)
      if (page !== null) onCursorSlideChange(page)
    }
  })

  // App's handler closes over the open deck and slide, so it's handed to
  // the editor here and kept current, rather than fixed when the editor
  // is created (see tiptap/image-input.ts).
  useEffect(() => {
    if (!editor) return
    setInsertImagesHandler(editor, onInsertImages)
    return () => setInsertImagesHandler(editor, null)
  }, [editor, onInsertImages])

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
            {BUBBLE_MENU_BUTTONS.map(({ label, icon, action }) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                className="bubble-menu-button"
                onMouseDown={runOnMouseDown(editor, action)}
              >
                {icon}
              </button>
            ))}
          </div>
        </BubbleMenu>
      )}
      {editor && findRequest > 0 && (
        <FindBar editor={editor} focusRequest={findRequest} onClose={onCloseFind} />
      )}
      <div className="notes-editor-scroll">
        <EditorContent editor={editor} />
      </div>
      {editor && mathRequest && (
        // Keyed so clicking a different equation while one is open starts
        // a fresh popover instead of reusing the old one's typed state.
        <MathEditorPopover
          key={JSON.stringify(mathRequest)}
          editor={editor}
          request={mathRequest}
          onClose={() => setMathRequest(null)}
        />
      )}
    </div>
  )
}
