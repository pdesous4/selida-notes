import { useEffect, useState } from 'react'
import { isDeckFile } from '../../../shared/presentation-file'

// What a dragged PDF or PowerPoint file reports as its type while it's
// still being dragged (only the type is known then, not the file name).
const DECK_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint'
])

function isDraggingFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false
}

function isDraggingDeck(event: DragEvent): boolean {
  const items = event.dataTransfer?.items
  if (!items) return false
  return Array.from(items).some((item) => item.kind === 'file' && DECK_MIME_TYPES.has(item.type))
}

interface DeckFileDropOptions {
  // Null while a dropped deck can't be imported right now (no library yet,
  // or an import already running) - the drop is then simply ignored.
  onDeckDropped: ((deckPath: string) => void) | null
  onError: (message: string) => void
}

// Lets the student drop a PDF or PowerPoint file anywhere on the window to
// import it. Returns whether a deck is currently being dragged over the
// window, for a "drop to import" overlay.
//
// Also stops every other file drop from navigating the window to that
// file - Chromium's default, which would replace the app with a PDF viewer.
// Images dropped onto the notes are handled before this by the editor
// (tiptap/image-input.ts), which marks the drop as handled.
export function useDeckFileDrop({ onDeckDropped, onError }: DeckFileDropOptions): boolean {
  const [deckDragActive, setDeckDragActive] = useState(false)
  const enabled = onDeckDropped !== null

  useEffect(() => {
    function handleDragOver(event: DragEvent): void {
      if (!isDraggingFiles(event)) return
      // Without this the drop event never fires and Chromium navigates.
      event.preventDefault()
      if (enabled && isDraggingDeck(event)) {
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
        setDeckDragActive(true)
      }
    }

    function handleDragLeave(event: DragEvent): void {
      // relatedTarget is null only when the drag leaves the window itself,
      // not when it moves from one element to another inside it.
      if (event.relatedTarget === null) setDeckDragActive(false)
    }

    function handleDrop(event: DragEvent): void {
      setDeckDragActive(false)
      if (!isDraggingFiles(event)) return
      event.preventDefault()

      const decks = Array.from(event.dataTransfer?.files ?? []).filter((file) =>
        isDeckFile(file.name)
      )
      if (decks.length === 0 || onDeckDropped === null) return
      if (decks.length > 1) {
        onError('Drop one slide deck at a time.')
        return
      }
      const deckPath = window.api.getPathForFile(decks[0])
      if (deckPath.length === 0) {
        onError("Couldn't find where the dropped file is saved. Try Import instead.")
        return
      }
      onDeckDropped(deckPath)
    }

    window.addEventListener('dragover', handleDragOver)
    window.addEventListener('dragleave', handleDragLeave)
    window.addEventListener('drop', handleDrop)
    return () => {
      window.removeEventListener('dragover', handleDragOver)
      window.removeEventListener('dragleave', handleDragLeave)
      window.removeEventListener('drop', handleDrop)
    }
  }, [enabled, onDeckDropped, onError])

  return deckDragActive && enabled
}
