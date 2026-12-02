import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ViewerSlide } from './SlideViewer'
import { useModalFocusTrap } from '../hooks/use-modal-focus-trap'

interface ReviewModeProps {
  slides: ViewerSlide[]
  bookmarkedPages: number[]
  onClose: () => void
  onJumpToSlide: (page: number) => void
}

// A modal for flipping through just the current deck's starred slides,
// separate from the normal slide viewer (which flips through every slide).
// Opened fresh each time (App.tsx recomputes bookmarkedPages from the
// editor's doc right before mounting this), so it can't show a stale list
// if a star was toggled since the last time it was open.
export function ReviewMode({
  slides,
  bookmarkedPages,
  onClose,
  onJumpToSlide
}: ReviewModeProps): React.JSX.Element {
  const [index, setIndex] = useState(0)
  const containerRef = useModalFocusTrap<HTMLDivElement>(onClose)

  const page = bookmarkedPages[index]
  const slide = slides.find((s) => s.page === page)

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
        {bookmarkedPages.length === 0 || !slide ? (
          <p className="review-mode-empty">
            No starred slides yet. Click the star in a slide&apos;s heading to bookmark it.
          </p>
        ) : (
          <>
            <img src={slide.imageUrl} alt={`Slide ${page}`} className="review-mode-image" />
            {/* Same Prev / position / Next pill as the editor's slide pane. */}
            <div className="slide-viewer-nav">
              <button
                className="slide-viewer-nav-button"
                onClick={() => setIndex((value) => value - 1)}
                disabled={index <= 0}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                Prev
              </button>
              <span className="review-mode-position">
                Starred {index + 1} of {bookmarkedPages.length} (Slide {page})
              </span>
              <button
                className="slide-viewer-nav-button"
                onClick={() => setIndex((value) => value + 1)}
                disabled={index >= bookmarkedPages.length - 1}
              >
                Next
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </>
        )}
        <div className="modal-actions">
          <button onClick={onClose}>Close</button>
          {slide && (
            <button className="button-primary" onClick={() => onJumpToSlide(page)}>
              Go to this slide
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
