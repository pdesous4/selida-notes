import { useModalFocusTrap } from '../hooks/use-modal-focus-trap'

interface ConfirmDeletePromptProps {
  title: string
  message: string
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}

// window.confirm() would work in Electron's renderer, unlike prompt() -
// but a custom modal keeps this consistent with every other dialog in the
// app (RenamePrompt, RecoveryPrompt, ...).
export function ConfirmDeletePrompt({
  title,
  message,
  error,
  onCancel,
  onConfirm
}: ConfirmDeletePromptProps): React.JSX.Element {
  const containerRef = useModalFocusTrap<HTMLDivElement>(onCancel)

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        ref={containerRef}
        className="modal-panel confirm-delete-panel"
        role="alertdialog"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <h2>{title}</h2>
        <p>{message}</p>
        {error && (
          <p role="alert" className="confirm-delete-error">
            {error}
          </p>
        )}
        <div className="confirm-delete-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="confirm-delete-button" onClick={onConfirm}>
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}
