import { useState, type FormEvent } from 'react'
import type { Editor } from '@tiptap/core'
import { useModalFocusTrap } from '../hooks/use-modal-focus-trap'

interface MathPromptProps {
  editor: Editor
  onClose: () => void
}

// window.prompt() doesn't exist in Electron's renderer (throws "prompt() is
// not supported"), so LaTeX input needs its own small form rather than the
// usual browser prompt shortcut. Triggered from the "/" menu's Math item
// (see tiptap/slash-command.ts) rather than a toolbar button.
export function MathPrompt({ editor, onClose }: MathPromptProps): React.JSX.Element {
  const [latex, setLatex] = useState('')
  const containerRef = useModalFocusTrap<HTMLFormElement>(onClose)

  function submit(event: FormEvent): void {
    event.preventDefault()
    if (latex.trim().length > 0) {
      editor.chain().focus().insertBlockMath({ latex: latex.trim() }).run()
      // See the selection-collapse note in NotesEditor.tsx's bubble menu
      // buttons - the same lingering-selection data-loss bug applies here.
      editor.commands.setTextSelection(editor.state.selection.to)
    }
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        ref={containerRef}
        className="modal-panel math-prompt-panel"
        role="dialog"
        aria-label="Insert math equation"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <label htmlFor="math-latex-input">LaTeX for the equation</label>
        <input
          id="math-latex-input"
          type="text"
          autoFocus
          value={latex}
          onChange={(event) => setLatex(event.target.value)}
          placeholder="e.g. \frac{a}{b}"
        />
        <div className="math-prompt-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit">Insert</button>
        </div>
      </form>
    </div>
  )
}
