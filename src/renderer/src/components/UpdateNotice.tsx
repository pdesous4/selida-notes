import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import type { AvailableUpdate } from '../../../shared/version-check'

// "Version 0.3.0 is available" on Home, with a link to its GitHub release
// page. Only on Home, so it never interrupts a lecture. Nothing installs
// itself; dismissing hides that version for good (a newer one still shows).
export function UpdateNotice(): React.JSX.Element | null {
  const [update, setUpdate] = useState<AvailableUpdate | null>(null)

  useEffect(() => {
    let cancelled = false
    window.api
      .getAvailableUpdate()
      .then((available) => {
        if (!cancelled) setUpdate(available)
      })
      .catch(() => {
        // A failed check is never worth interrupting anyone for.
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (update === null) return null

  function dismiss(): void {
    if (update === null) return
    void window.api.dismissUpdate(update.version)
    setUpdate(null)
  }

  return (
    <div className="update-notice" role="status">
      <span className="update-notice-text">
        Version {update.version} of Selida Notes is available.
      </span>
      {/* Opens in the default browser (the main process sends every new
          window there - see setWindowOpenHandler). */}
      <a className="update-notice-link" href={update.url} target="_blank" rel="noreferrer">
        <Download size={14} aria-hidden="true" />
        Download
      </a>
      <button
        type="button"
        className="update-notice-dismiss"
        aria-label="Dismiss update notice"
        title="Not now"
        onClick={dismiss}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  )
}
