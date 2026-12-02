import type { AnyExtension } from '@tiptap/core'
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
import { MathEditing, type MathEditRequest } from './math-editing'
import { ImageInput } from './image-input'
import { Find } from './find'

export interface CreateNoteExtensionsOptions {
  // Only the real, on-screen editor needs this (to open the math editor
  // popover on click, Ctrl+Shift+E, or "/math"); the headless converter in
  // notes-doc-bridge.ts never edits math itself, so it's left unset there.
  onOpenMathEditor?: (request: MathEditRequest) => void
}

// Shared by the real, on-screen NotesEditor and the headless converter
// editor in notes-doc-bridge.ts, so both understand exactly the same set
// of node/mark types - otherwise the converter could silently drop
// something the real editor lets you type.
export function createNoteExtensions(options: CreateNoteExtensionsOptions = {}): AnyExtension[] {
  const onOpenMathEditor = options.onOpenMathEditor ?? (() => {})
  // Clicking an equation opens it for editing. Only set when a real editor
  // is listening, since the math node views swallow the click once it is.
  const mathClick = (kind: 'inline' | 'block'): { onClick?: MathClickHandler } =>
    options.onOpenMathEditor
      ? {
          onClick: (node, pos) =>
            onOpenMathEditor({ kind, mode: 'edit', pos, latex: String(node.attrs.latex ?? '') })
        }
      : {}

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
      katexOptions: { throwOnError: false },
      inlineOptions: mathClick('inline'),
      blockOptions: mathClick('block')
    }),
    MathEditing.configure({ onOpenMathEditor }),
    TaskList,
    TaskItem.configure({ nested: true }),
    SlideSection,
    NoteImage,
    SlashCommand.configure({ onOpenMathEditor }),
    TabIndent,
    // Inert until NotesEditor gives it a handler, so the headless converter
    // can include it too.
    ImageInput,
    // Likewise inert until the find bar sets a query.
    Find
  ]
}

type MathClickHandler = (node: { attrs: Record<string, unknown> }, pos: number) => void
