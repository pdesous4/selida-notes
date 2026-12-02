import { useState, type FormEvent } from 'react'
import { useModalFocusTrap } from '../hooks/use-modal-focus-trap'

interface RenamePromptProps {
  title: string
  initialValue: string
  error: string | null
  onCancel: () => void
  onSubmit: (newName: string) => void
}

// window.prompt() doesn't exist in Electron's renderer (throws "prompt()
// is not supported"), so it needs its own small form instead
// of the usual browser prompt shortcut.
export function RenamePrompt({
  title,
  initialValue,
  error,
  onCancel,
  onSubmit
}: RenamePromptProps): React.JSX.Element {
  const [name, setName] = useState(initialValue)
  const containerRef = useModalFocusTrap<HTMLFormElement>(onCancel)

  function submit(event: FormEvent): void {
    event.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length === 0) return
    onSubmit(trimmed)
  }

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <form
        ref={containerRef}
        className="modal-panel rename-prompt-panel"
        role="dialog"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <h2>{title}</h2>
        <label className="field-label" htmlFor="rename-input">
          New name
        </label>
        <input
          id="rename-input"
          className="text-input"
          type="text"
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="button-primary" disabled={name.trim().length === 0}>
            Save
          </button>
        </div>
      </form>
    </div>
  )
}
