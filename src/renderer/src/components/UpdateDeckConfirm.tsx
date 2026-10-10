import { useModalFocusTrap } from '../hooks/use-modal-focus-trap'

interface UpdateDeckConfirmProps {
  totalNewSlides: number
  matchedCount: number
  newSlideCount: number
  unmatchedOldCount: number
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}

// Shown after planDeckUpdate has already matched the revised deck against
// the current one (see notes-format/update-deck.ts) and before anything on
// disk actually changes - the plan is only ever applied once the student
// explicitly confirms it here, never automatically.
export function UpdateDeckConfirm({
  totalNewSlides,
  matchedCount,
  newSlideCount,
  unmatchedOldCount,
  error,
  onCancel,
  onConfirm
}: UpdateDeckConfirmProps): React.JSX.Element {
  const containerRef = useModalFocusTrap<HTMLDivElement>(onCancel)

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        ref={containerRef}
        className="modal-panel update-deck-confirm-panel"
        role="alertdialog"
        aria-label="Update this deck"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Update this deck with the revised slides?</h2>
        <p>
          {matchedCount} of {totalNewSlides} slides matched the current deck by content and will
          keep their notes. {newSlideCount} slide{newSlideCount === 1 ? '' : 's'}{' '}
          {newSlideCount === 1 ? 'is' : 'are'} new and will start empty.
        </p>
        {unmatchedOldCount > 0 && (
          <p>
            {unmatchedOldCount} old slide{unmatchedOldCount === 1 ? '' : 's'} no longer match
            anything in the revised deck - their notes will be kept in a new section at the end
            instead of being lost.
          </p>
        )}
        <p className="update-deck-confirm-backup-note">
          A backup of the current notes file is saved automatically before anything changes.
        </p>
        {error && (
          <p role="alert" className="update-deck-confirm-error">
            {error}
          </p>
        )}
        <div className="update-deck-confirm-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="update-deck-confirm-button" onClick={onConfirm}>
            Update deck
          </button>
        </div>
      </div>
    </div>
  )
}
