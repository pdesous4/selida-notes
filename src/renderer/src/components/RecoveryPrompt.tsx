import { useModalFocusTrap } from '../hooks/use-modal-focus-trap'

interface RecoveryPromptProps {
  onDiscard: () => void
  onRestore: () => void
}

// Shown when a deck's recovery snapshot still exists at the moment it's
// opened - the signal that the last session ended before a real save ever
// caught up to it (an ordinary close always clears the snapshot right
// after flushing - see App.tsx's saveNow). Modeled on ConfirmDeletePrompt
// for the same reason every other dialog here is a custom modal: nothing
// in this flow should look or behave differently from the rest of the app.
export function RecoveryPrompt({ onDiscard, onRestore }: RecoveryPromptProps): React.JSX.Element {
  const containerRef = useModalFocusTrap<HTMLDivElement>(onDiscard)

  return (
    <div className="modal-backdrop" onClick={onDiscard}>
      <div
        ref={containerRef}
        className="modal-panel recovery-prompt-panel"
        role="alertdialog"
        aria-label="Restore unsaved changes"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Restore unsaved changes?</h2>
        <p>
          The app didn&apos;t close normally last time you had this deck open. There are changes
          here newer than what was last saved.
        </p>
        <div className="recovery-prompt-actions">
          <button type="button" onClick={onDiscard}>
            Discard
          </button>
          <button type="button" className="recovery-prompt-restore" onClick={onRestore}>
            Restore
          </button>
        </div>
      </div>
    </div>
  )
}
