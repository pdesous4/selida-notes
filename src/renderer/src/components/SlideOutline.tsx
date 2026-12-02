import type { ViewerSlide } from './SlideViewer'
import { useModalFocusTrap } from '../hooks/use-modal-focus-trap'

interface SlideOutlineProps {
  slides: ViewerSlide[]
  currentPage: number
  onClose: () => void
  onJumpToSlide: (page: number) => void
}

// A grid of every slide's thumbnail for jumping straight to one, rather
// than stepping through Prev/Next (or Alt+Arrow) one at a time - the main
// navigation friction once a deck gets long. Unlike Review mode, which
// only lists starred slides, this always covers every slide in the deck.
export function SlideOutline({
  slides,
  currentPage,
  onClose,
  onJumpToSlide
}: SlideOutlineProps): React.JSX.Element {
  const containerRef = useModalFocusTrap<HTMLDivElement>(onClose)

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={containerRef}
        className="modal-panel slide-outline-panel"
        role="dialog"
        aria-label="Slide outline"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Slides</h2>
        <div className="slide-outline-grid">
          {slides.map((slide) => (
            <button
              key={slide.page}
              type="button"
              className={
                slide.page === currentPage
                  ? 'slide-outline-item slide-outline-item-current'
                  : 'slide-outline-item'
              }
              aria-current={slide.page === currentPage}
              // Without this, the accessible name would combine the image's
              // alt text and the page-number span into something like
              // "Slide 1 1" - this is what a screen reader actually
              // announces for the button instead.
              aria-label={`Slide ${slide.page}`}
              onClick={() => onJumpToSlide(slide.page)}
            >
              {/* Lazy, so opening the outline of a long deck only decodes
                  the thumbnails in view - decoding all 150 full-size slide
                  images up front took ~0.65s (spec.md backlog item 33). */}
              <img src={slide.imageUrl} alt="" loading="lazy" decoding="async" />
              <span aria-hidden="true">{slide.page}</span>
            </button>
          ))}
        </div>
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
