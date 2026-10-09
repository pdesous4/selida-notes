import type { AnyExtension, Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { TableKit } from '@tiptap/extension-table'
import { Mathematics } from '@tiptap/extension-mathematics'
import { TaskList } from '@tiptap/extension-task-list'
import { TaskItem } from '@tiptap/extension-task-item'
import { SlideSection } from './slide-section'
import { NoteImage } from './note-image'
import { Highlight } from './highlight'
import { SlashCommand } from './slash-command'
import { TabIndent } from './tab-indent'

export interface CreateNoteExtensionsOptions {
  // Only the real, on-screen editor needs this (to open the LaTeX modal);
  // the headless converter in notes-doc-bridge.ts never triggers "/math"
  // itself, so it's fine to leave unset there.
  onOpenMathPrompt?: (editor: Editor) => void
}

// Shared by the real, on-screen NotesEditor and the headless converter
// editor in notes-doc-bridge.ts, so both understand exactly the same set
// of node/mark types - otherwise the converter could silently drop
// something the real editor lets you type.
export function createNoteExtensions(options: CreateNoteExtensionsOptions = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      // Levels 1-2 are reserved for our own fixed "## Slide N" heading -
      // restricting here stops a student's own heading from being
      // mistaken for a slide boundary.
      heading: { levels: [3, 4, 5, 6] },
      link: { openOnClick: false }
    }),
    Markdown,
    Highlight,
    TableKit.configure({ table: { resizable: false } }),
    Mathematics.configure({
      katexOptions: { throwOnError: false }
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    SlideSection,
    NoteImage,
    SlashCommand.configure({
      onOpenMathPrompt: options.onOpenMathPrompt ?? (() => {})
    }),
    TabIndent
  ]
}
