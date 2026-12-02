import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { LibraryBookmark } from '../../../shared/review'
import { toAssetUrl } from '../../../shared/asset-url'
import { slideAssetFileName } from '../../../shared/slide-asset-path'
import { sanitizeFileNamePart } from '../../../notes-format'
import { joinPath, withoutExtension } from '../lib/join-path'
import { useModalFocusTrap } from '../hooks/use-modal-focus-trap'

interface LibraryReviewModeProps {
  bookmarks: LibraryBookmark[]
  onClose: () => void
  onOpenSlide: (coursePath: string, notesPath: string, page: number) => void
}

// The slide image's asset path follows the same naming convention
// loadDeck relies on (see shared/slide-asset-path.ts) - there's no editor
// instance to ask here, since this scans every deck in the library without
// opening any of them.
function imageUrlFor(bookmark: LibraryBookmark): string {
  const deckBaseName = sanitizeFileNamePart(withoutExtension(bookmark.deckFileName))
  return toAssetUrl(
    joinPath(bookmark.coursePath, `assets/${slideAssetFileName(deckBaseName, bookmark.page)}`)
  )
}

// Library-wide counterpart to the deck-scoped ReviewMode - flips through
// every starred slide across the whole library instead of just the open
// deck, the same way search already covers the whole library rather than
// one deck. Reached from Home, not the editor screen.
export function LibraryReviewMode({
  bookmarks,
  onClose,
  onOpenSlide
}: LibraryReviewModeProps): React.JSX.Element {
  const [index, setIndex] = useState(0)
  const containerRef = useModalFocusTrap<HTMLDivElement>(onClose)

  const current = bookmarks[index]

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={containerRef}
        className="modal-panel review-mode-panel"
        role="dialog"
        aria-label="Review starred slides"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Starred slides</h2>
        {bookmarks.length === 0 || !current ? (
          <p className="review-mode-empty">
            No starred slides in your library yet. Click the star in a slide&apos;s heading to
            bookmark it.
          </p>
        ) : (
          <>
            <p className="library-review-location">
              {current.course} / {current.deckName} - Slide {current.page}
            </p>
            <img
              src={imageUrlFor(current)}
              alt={`Slide ${current.page}`}
              className="review-mode-image"
            />
            {/* Same Prev / position / Next pill as the editor's slide pane. */}
            <div className="slide-viewer-nav">
              <button
                type="button"
                className="slide-viewer-nav-button"
                onClick={() => setIndex((value) => value - 1)}
                disabled={index <= 0}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                Prev
              </button>
              <span className="review-mode-position">
                Starred {index + 1} of {bookmarks.length}
              </span>
              <button
                type="button"
                className="slide-viewer-nav-button"
                onClick={() => setIndex((value) => value + 1)}
                disabled={index >= bookmarks.length - 1}
              >
                Next
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </>
        )}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            Close
          </button>
          {current && (
            <button
              type="button"
              className="button-primary"
              onClick={() => onOpenSlide(current.coursePath, current.notesPath, current.page)}
            >
              Go to this slide
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
