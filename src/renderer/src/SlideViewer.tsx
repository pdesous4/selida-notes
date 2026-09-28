import { useEffect } from 'react'

export interface ViewerSlide {
  page: number
  imageUrl: string
}

interface SlideViewerProps {
  slides: ViewerSlide[]
  currentPage: number
  onNavigate: (page: number) => void
}

export function SlideViewer({
  slides,
  currentPage,
  onNavigate
}: SlideViewerProps): React.JSX.Element {
  const index = slides.findIndex((slide) => slide.page === currentPage)
  const current = slides[index] ?? slides[0]

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (!event.altKey) return
      if (event.key === 'ArrowRight' && index < slides.length - 1) {
        event.preventDefault()
        onNavigate(slides[index + 1].page)
      } else if (event.key === 'ArrowLeft' && index > 0) {
        event.preventDefault()
        onNavigate(slides[index - 1].page)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [index, slides, onNavigate])

  if (!current) {
    return <div className="slide-viewer" />
  }

  return (
    <div className="slide-viewer">
      <img src={current.imageUrl} alt={`Slide ${current.page}`} className="slide-viewer-image" />
      <div className="slide-viewer-controls">
        <button onClick={() => onNavigate(slides[index - 1].page)} disabled={index <= 0}>
          Prev
        </button>
        <span>
          Slide {current.page} of {slides.length}
        </span>
        <button
          onClick={() => onNavigate(slides[index + 1].page)}
          disabled={index >= slides.length - 1}
        >
          Next
        </button>
      </div>
    </div>
  )
}
