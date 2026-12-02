import { useEffect, useState } from 'react'
import { ZoomIn } from 'lucide-react'
import { DEFAULT_ZOOM, zoomPercentLabel } from '../../../shared/zoom'

// Shows the whole-app zoom (e.g. "110%") whenever it isn't 100%, so a
// zoom set with Ctrl+Plus or the mouse wheel - and remembered across
// launches - never goes unexplained. Clicking it goes back to 100%.
// Nothing is shown at 100%.
export function ZoomIndicator(): React.JSX.Element | null {
  const [zoom, setZoom] = useState(DEFAULT_ZOOM)

  useEffect(() => {
    let cancelled = false
    window.api.getZoomFactor().then((factor) => {
      if (!cancelled) setZoom(factor)
    })
    const unsubscribe = window.api.onZoomChanged(setZoom)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  if (Math.abs(zoom - DEFAULT_ZOOM) < 0.001) return null

  const label = zoomPercentLabel(zoom)
  return (
    <button
      type="button"
      className="zoom-indicator"
      aria-label={`Zoom ${label}, reset to 100%`}
      title="Reset zoom to 100% (Ctrl+0)"
      onClick={() => void window.api.resetZoom()}
    >
      <ZoomIn size={14} aria-hidden="true" />
      {label}
    </button>
  )
}
