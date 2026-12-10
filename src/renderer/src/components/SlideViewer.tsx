import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, Scissors, X } from 'lucide-react'
import { matchesBinding, type ResolvedKeybindings } from '../../../shared/keybindings'
import { cropToPng } from '../lib/slide-image-png'

export interface ViewerSlide {
  page: number
  imageUrl: string
}

interface SlideViewerProps {
  slides: ViewerSlide[]
  currentPage: number
  keybindings: ResolvedKeybindings
  hidden: boolean
  // Percentage of the editor screen's width, set by dragging the resizer
  // in App.tsx. Applied inline since it's a user-adjustable value, not a
  // fixed layout constant that belongs in the stylesheet.
  width: number
  onNavigate: (page: number) => void
  onSnip: (png: Uint8Array) => void
  // Puts the whole current slide into the notes. App.tsx loads the image
  // itself (see slideImageToPng), so this also works while the panel is
  // hidden and there's no rendered <img> to read from.
  onAddFullSlide: () => void
}

interface DragRect {
  left: number
  top: number
  width: number
  height: number
}

// Maps a point in the <img>'s CSS box to natural (pixel) coordinates,
// accounting for the letterboxing that `object-fit: contain` introduces.
function toNaturalRect(img: HTMLImageElement, box: DragRect): DragRect {
  const rect = img.getBoundingClientRect()
  const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight)
  const renderedWidth = img.naturalWidth * scale
  const renderedHeight = img.naturalHeight * scale
  const offsetX = (rect.width - renderedWidth) / 2
  const offsetY = (rect.height - renderedHeight) / 2

  const toNaturalX = (x: number): number =>
    Math.min(Math.max((x - offsetX) / scale, 0), img.naturalWidth)
  const toNaturalY = (y: number): number =>
    Math.min(Math.max((y - offsetY) / scale, 0), img.naturalHeight)

  const left = toNaturalX(box.left)
  const top = toNaturalY(box.top)
  return {
    left,
    top,
    width: toNaturalX(box.left + box.width) - left,
    height: toNaturalY(box.top + box.height) - top
  }
}

export function SlideViewer({
  slides,
  currentPage,
  keybindings,
  hidden,
  width,
  onNavigate,
  onSnip,
  onAddFullSlide
}: SlideViewerProps): React.JSX.Element | null {
  const index = slides.findIndex((slide) => slide.page === currentPage)
  const current = slides[index] ?? slides[0]

  const imageRef = useRef<HTMLImageElement>(null)
  const [snipMode, setSnipMode] = useState(false)
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null)
  const [dragRect, setDragRect] = useState<DragRect | null>(null)

  // Kept mounted (rather than unmounted by the parent) so this listener -
  // and slide navigation with it - keeps working while the panel is
  // hidden, not just while it's visible.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (matchesBinding(event, keybindings.nextSlide) && index < slides.length - 1) {
        event.preventDefault()
        onNavigate(slides[index + 1].page)
      } else if (matchesBinding(event, keybindings.prevSlide) && index > 0) {
        event.preventDefault()
        onNavigate(slides[index - 1].page)
      } else if (matchesBinding(event, keybindings.toggleSnip) && !hidden) {
        // Guarded on !hidden: there's no rendered slide image to crop while
        // the panel is hidden, so toggling snipMode here would just leave
        // crop mode silently active until the panel is shown again.
        event.preventDefault()
        setSnipMode((value) => !value)
      } else if (matchesBinding(event, keybindings.addFullSlide) && slides.length > 0) {
        // Not guarded on hidden, unlike snip: there's nothing to drag, so
        // adding the slide you're on works with the panel hidden too.
        event.preventDefault()
        onAddFullSlide()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [index, slides, keybindings, onNavigate, onAddFullSlide, hidden])

  // Decode the slides either side of this one ahead of time, so Next/Prev
  // shows them at once. In continuous mode nothing else has loaded them
  // (the notes don't show every slide), and decoding a full-size slide
  // image on demand made each change noticeably slower on long decks
  // (spec.md backlog item 33).
  useEffect(() => {
    for (const neighbour of [slides[index - 1], slides[index + 1]]) {
      if (!neighbour) continue
      const image = new Image()
      image.src = neighbour.imageUrl
      image.decode().catch(() => {
        // Only a head start - a failure here shows up when the slide is
        // actually opened, not now.
      })
    }
  }, [index, slides])

  if (hidden) return null

  const style = { width: `${width}%` }

  if (!current) {
    return <div className="slide-viewer" style={style} />
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>): void {
    if (!snipMode) return
    const container = event.currentTarget.getBoundingClientRect()
    setDragStart({ x: event.clientX - container.left, y: event.clientY - container.top })
    setDragRect(null)
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>): void {
    if (!snipMode || !dragStart) return
    const container = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - container.left
    const y = event.clientY - container.top
    setDragRect({
      left: Math.min(dragStart.x, x),
      top: Math.min(dragStart.y, y),
      width: Math.abs(x - dragStart.x),
      height: Math.abs(y - dragStart.y)
    })
  }

  async function handlePointerUp(): Promise<void> {
    setDragStart(null)
    const img = imageRef.current
    if (!img || !dragRect || dragRect.width < 4 || dragRect.height < 4) {
      setDragRect(null)
      return
    }

    const natural = toNaturalRect(img, dragRect)
    setDragRect(null)
    setSnipMode(false)

    if (natural.width < 1 || natural.height < 1) return
    onSnip(await cropToPng(img, natural))
  }

  return (
    <div className="slide-viewer" style={style}>
      <div
        className={`slide-viewer-frame${snipMode ? ' slide-viewer-frame-snipping' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <img
          ref={imageRef}
          src={current.imageUrl}
          alt={`Slide ${current.page}`}
          className="slide-viewer-image"
          draggable={false}
          crossOrigin="anonymous"
        />
        {dragRect && (
          <div
            className="slide-viewer-drag-rect"
            style={{
              left: dragRect.left,
              top: dragRect.top,
              width: dragRect.width,
              height: dragRect.height
            }}
          />
        )}
      </div>
      <div className="slide-viewer-controls">
        <div className="slide-viewer-nav">
          <button
            className="slide-viewer-nav-button"
            onClick={() => onNavigate(slides[index - 1].page)}
            disabled={index <= 0}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            Prev
          </button>
          <span className="slide-viewer-position">
            Slide {current.page} of {slides.length}
          </span>
          <button
            className="slide-viewer-nav-button"
            onClick={() => onNavigate(slides[index + 1].page)}
            disabled={index >= slides.length - 1}
          >
            Next
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        <button
          className="slide-viewer-snip-button"
          onClick={() => setSnipMode((value) => !value)}
          aria-pressed={snipMode}
        >
          {snipMode ? (
            <X size={16} aria-hidden="true" />
          ) : (
            <Scissors size={16} aria-hidden="true" />
          )}
          {snipMode ? 'Cancel snip' : 'Snip'}
        </button>
        <button
          className="slide-viewer-full-slide-button"
          onClick={onAddFullSlide}
          aria-label="Add full slide"
          title={`Add the whole slide to your notes (${keybindings.addFullSlide})`}
        >
          <ImagePlus size={16} aria-hidden="true" />
          Full slide
        </button>
      </div>
    </div>
  )
}
