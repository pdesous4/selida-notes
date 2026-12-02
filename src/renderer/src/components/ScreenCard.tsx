import type { ReactNode } from 'react'
import { NotebookPen } from 'lucide-react'

interface ScreenCardProps {
  title: string
  tagline?: string
  children: ReactNode
}

// The full-window screens outside the editor and Home - first run, loading,
// import, and the error fallback - share one look: a centred card with the
// same app mark and header Home uses, so moving between them feels like one
// app rather than a styled screen next to bare browser defaults.
//
// The outer element keeps the `app-placeholder` class, which tests use to
// wait for the first screen to appear.
export function ScreenCard({ title, tagline, children }: ScreenCardProps): React.JSX.Element {
  return (
    <div className="app-placeholder">
      <div className="screen-card">
        <header className="screen-card-header">
          <span className="home-logo" aria-hidden="true">
            <NotebookPen size={20} />
          </span>
          <div className="home-header-text">
            <h1>{title}</h1>
            {tagline && <p className="home-tagline">{tagline}</p>}
          </div>
        </header>
        {children}
      </div>
    </div>
  )
}
