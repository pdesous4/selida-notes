import { Extension, type Editor } from '@tiptap/core'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { noteImageExtension } from '../../../shared/note-image-file'

// Called with the image files from a paste or drop, after the cursor has
// been placed where they should go. Saving is async and lives in App.tsx
// (it needs the open course and deck), so the editor only hands them over.
export type InsertImagesHandler = (files: File[]) => void

interface ImageInputStorage {
  // Set by NotesEditor once the editor exists, and kept current as App's
  // handler changes. Held here rather than as an extension option because
  // options are fixed when the editor is created, while the handler closes
  // over whichever deck and slide are open now. Null (e.g. in the headless
  // converter) means images aren't accepted and the editor behaves as before.
  onInsertImages: InsertImagesHandler | null
}

declare module '@tiptap/core' {
  interface Storage {
    imageInput: ImageInputStorage
  }
}

// Gives an editor the handler for pasted and dropped images, or takes it
// away again with null.
export function setInsertImagesHandler(editor: Editor, handler: InsertImagesHandler | null): void {
  editor.storage.imageInput.onInsertImages = handler
}

// The image files in a paste or drop that the notes accept. Anything else
// (plain text, HTML, a PDF) is left to the editor's normal handling.
function acceptedImageFiles(data: DataTransfer | null): File[] {
  if (data === null) return []
  return Array.from(data.files).filter((file) => noteImageExtension(file.type) !== null)
}

// Lets the student paste a screenshot or drop a photo (of the whiteboard,
// say) straight into the notes, not only snip from the slide. Pasted
// images go in at the cursor; dropped ones where they're dropped.
export const ImageInput = Extension.create<Record<string, never>, ImageInputStorage>({
  name: 'imageInput',

  addStorage() {
    return { onInsertImages: null }
  },

  addProseMirrorPlugins() {
    const storage = this.storage
    return [
      new Plugin({
        key: new PluginKey('imageInput'),
        props: {
          handlePaste(_view, event) {
            const handler = storage.onInsertImages
            const files = acceptedImageFiles(event.clipboardData)
            if (handler === null || files.length === 0) return false
            event.preventDefault()
            handler(files)
            return true
          },

          handleDrop(view, event, _slice, moved) {
            // `moved` is a drag within the editor itself (e.g. moving an
            // existing image) - leave that to ProseMirror.
            const handler = storage.onInsertImages
            if (moved || handler === null) return false
            const files = acceptedImageFiles(event.dataTransfer)
            if (files.length === 0) return false
            event.preventDefault()

            const target = view.posAtCoords({ left: event.clientX, top: event.clientY })
            if (target !== null) {
              const selection = TextSelection.near(view.state.doc.resolve(target.pos))
              view.dispatch(view.state.tr.setSelection(selection))
            }
            view.focus()
            handler(files)
            return true
          }
        }
      })
    ]
  }
})
