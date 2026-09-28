import { useEffect, useState } from 'react'
import { renderPdfSlides } from './pdf-import'

function baseName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() ?? filePath
}

type ImportStatus =
  | { kind: 'idle' }
  | { kind: 'rendering'; page: number; total: number }
  | { kind: 'writing' }
  | { kind: 'done'; notesPath: string }
  | { kind: 'error'; message: string }

function App(): React.JSX.Element {
  const [libraryRoot, setLibraryRoot] = useState<string | null>(null)
  const [course, setCourse] = useState('')
  const [status, setStatus] = useState<ImportStatus>({ kind: 'idle' })

  useEffect(() => {
    window.api.getLibraryRoot().then(setLibraryRoot)
  }, [])

  async function chooseLibraryRoot(): Promise<void> {
    const root = await window.api.chooseLibraryRoot()
    if (root) setLibraryRoot(root)
  }

  async function importDeck(): Promise<void> {
    if (!libraryRoot || course.trim().length === 0) return

    try {
      const pdfPath = await window.api.pickPdfFile()
      if (!pdfPath) return

      const pdfBytes = await window.api.readFileBytes(pdfPath)

      setStatus({ kind: 'rendering', page: 0, total: 0 })
      const slides = await renderPdfSlides(pdfBytes, (page, total) =>
        setStatus({ kind: 'rendering', page, total })
      )

      setStatus({ kind: 'writing' })
      const result = await window.api.importDeck({
        rootPath: libraryRoot,
        course: course.trim(),
        deckFileName: baseName(pdfPath),
        pdfPath,
        slides
      })

      setStatus({ kind: 'done', notesPath: result.notesPath })
    } catch (error) {
      setStatus({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  }

  if (!libraryRoot) {
    return (
      <div className="app-placeholder">
        <h1>Selida Notes</h1>
        <p>Choose a folder where your courses and notes will be stored.</p>
        <button onClick={chooseLibraryRoot}>Choose library folder</button>
      </div>
    )
  }

  return (
    <div className="app-placeholder">
      <h1>Selida Notes</h1>
      <p>Library: {libraryRoot}</p>
      <input
        type="text"
        placeholder="Course name (e.g. CS101)"
        value={course}
        onChange={(e) => setCourse(e.target.value)}
      />
      <button onClick={importDeck} disabled={course.trim().length === 0}>
        Import PDF deck
      </button>
      {status.kind === 'rendering' && (
        <p>
          Rendering slide {status.page} of {status.total || '?'}...
        </p>
      )}
      {status.kind === 'writing' && <p>Writing notes file...</p>}
      {status.kind === 'done' && <p>Done. Notes file: {status.notesPath}</p>}
      {status.kind === 'error' && <p role="alert">Error: {status.message}</p>}
    </div>
  )
}

export default App
