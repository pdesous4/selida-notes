import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react'
import { clearFind, getFindState, setFindQuery, stepFind } from '../tiptap/find'

interface FindBarProps {
  editor: Editor
  // Changes every time the find shortcut is pressed, so pressing it again
  // while the bar is open moves focus back to (and selects) the query.
  focusRequest: number
  onClose: () => void
}

// The find bar above the notes (Ctrl+F). Searches only the open deck's
// notes - Home's search covers the whole library, slide text included.
export function FindBar({ editor, focusRequest, onClose }: FindBarProps): React.JSX.Element {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const { count, current } = useEditorState({
    editor,
    selector: ({ editor }) => {
      const find = getFindState(editor.state)
      return { count: find.matches.length, current: find.current }
    }
  })

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusRequest])

  // Highlights go away with the bar, whichever way it's closed. (Switching
  // decks destroys the editor first, taking its highlights with it.)
  useEffect(
    () => () => {
      if (!editor.isDestroyed) clearFind(editor)
    },
    [editor]
  )

  function close(): void {
    onClose()
    editor.commands.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') {
      event.preventDefault()
      stepFind(editor, event.shiftKey ? -1 : 1)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }

  const hasQuery = query.trim().length > 0
  const status = !hasQuery ? '' : count === 0 ? 'No matches' : `${current + 1} of ${count}`

  return (
    <div className="find-bar" role="search" aria-label="Find in notes">
      <Search size={15} className="find-bar-icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type="text"
        className="find-bar-input"
        placeholder="Find in notes"
        aria-label="Find in notes"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setFindQuery(editor, event.target.value)
        }}
        onKeyDown={handleKeyDown}
      />
      <span className="find-bar-status" aria-live="polite">
        {status}
      </span>
      <button
        type="button"
        className="find-bar-button"
        aria-label="Previous match"
        disabled={count === 0}
        onClick={() => stepFind(editor, -1)}
      >
        <ChevronUp size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="find-bar-button"
        aria-label="Next match"
        disabled={count === 0}
        onClick={() => stepFind(editor, 1)}
      >
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <button type="button" className="find-bar-button" aria-label="Close find" onClick={close}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
