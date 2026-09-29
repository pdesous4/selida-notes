import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useEffect } from 'react'
import type { JSONContent, Editor } from '@tiptap/core'
import { SlideSection } from './tiptap/slide-section'
import { NoteImage } from './tiptap/note-image'
import { currentSlideSectionPage } from './tiptap/navigate'

interface NotesEditorProps {
  initialContent: JSONContent
  onReady: (editor: Editor) => void
  onChange: () => void
  onCursorSlideChange: (page: number) => void
}

// Rich formatting (bold, lists, headings, ...) is disabled: the notes
// format only persists plain text per slide section right now (see
// docs/notes-format.md), so offering formatting that silently vanishes on
// the next reload would be worse than not offering it.
export function NotesEditor({
  initialContent,
  onReady,
  onChange,
  onCursorSlideChange
}: NotesEditorProps): React.JSX.Element {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        bold: false,
        italic: false,
        strike: false,
        code: false,
        codeBlock: false,
        heading: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        blockquote: false,
        horizontalRule: false,
        hardBreak: false
      }),
      SlideSection,
      NoteImage
    ],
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

  return <EditorContent editor={editor} className="notes-editor" />
}
