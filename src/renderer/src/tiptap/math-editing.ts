import { Extension, type Editor } from '@tiptap/core'
import { Selection } from '@tiptap/pm/state'

// What the math editor popover (MathEditorPopover.tsx) is currently editing:
// an existing equation (clicked on), or a new one about to be inserted
// (Ctrl+Shift+E, or the "/" menu's math items). Nothing is inserted into
// the document until the student actually confirms, so cancelling a new
// equation leaves no empty node behind.
export type MathEditRequest =
  | { kind: 'inline' | 'block'; mode: 'edit'; pos: number; latex: string }
  | { kind: 'inline' | 'block'; mode: 'insert'; from: number; to: number; latex: string }

export interface MathEditingOptions {
  onOpenMathEditor: (request: MathEditRequest) => void
}

// Markdown stores math as $...$ / $$...$$, so a "$" inside the LaTeX would
// end the equation early on the next load and scramble the text around it.
export function latexSaveError(latex: string): string | null {
  return latex.includes('$') ? 'Equations can’t contain “$”' : null
}

// Opens the popover for a new inline equation at the cursor. If text is
// selected (within one block), it becomes the starting LaTeX and is
// replaced on confirm - same as Notion's equation shortcut.
export function requestInlineMath(editor: Editor): MathEditRequest {
  const { from, to, $from, $to } = editor.state.selection
  const sameBlock = $from.sameParent($to)
  return {
    kind: 'inline',
    mode: 'insert',
    from,
    to: sameBlock ? to : from,
    latex: sameBlock ? editor.state.doc.textBetween(from, to) : ''
  }
}

export function requestBlockMath(editor: Editor): MathEditRequest {
  const { from } = editor.state.selection
  return { kind: 'block', mode: 'insert', from, to: from, latex: '' }
}

// TipTap's own focus() command waits a frame before focusing the editor;
// keys typed in that gap (right after Enter/Esc in the popover) would land
// on nothing once the popover unmounts. Focusing synchronously, before the
// popover goes away, means every keystroke has somewhere to go.
function focusEditorNow(editor: Editor): void {
  editor.view.focus()
}

// Applies the popover's result. `restoreFocus` is false when the popover
// closed because the student clicked somewhere else - that click places
// its own cursor, and moving it back here would fight it.
export function commitMathEdit(
  editor: Editor,
  request: MathEditRequest,
  rawLatex: string,
  restoreFocus: boolean
): void {
  applyMathEdit(editor, request, rawLatex.trim(), restoreFocus)
  if (restoreFocus) focusEditorNow(editor)
}

function applyMathEdit(
  editor: Editor,
  request: MathEditRequest,
  latex: string,
  restoreFocus: boolean
): void {
  if (latexSaveError(latex)) return
  const chain = editor.chain()

  if (request.mode === 'edit') {
    const node = editor.state.doc.nodeAt(request.pos)
    if (!node) return
    if (latex.length === 0) {
      // Clearing an equation and confirming deletes it, rather than leaving
      // an invisible empty node in the notes.
      chain.deleteRange({ from: request.pos, to: request.pos + node.nodeSize })
    } else if (latex !== node.attrs.latex) {
      chain.command(({ tr }) => {
        tr.setNodeMarkup(request.pos, undefined, { ...node.attrs, latex })
        return true
      })
    }
    if (restoreFocus) {
      const after = latex.length === 0 ? request.pos : request.pos + node.nodeSize
      chain.command(({ tr }) => {
        tr.setSelection(Selection.near(tr.doc.resolve(after)))
        return true
      })
    }
    chain.run()
    return
  }

  if (latex.length === 0) {
    if (restoreFocus) chain.setTextSelection(request.from).run()
    return
  }

  if (request.kind === 'inline') {
    chain
      .deleteRange({ from: request.from, to: request.to })
      .insertInlineMath({ latex, pos: request.from })
      .setTextSelection(request.from + 1)
      .run()
    return
  }

  // A paragraph after the equation gives the student somewhere to keep
  // typing; inserting into an empty paragraph (the usual "/" menu case)
  // replaces it, so this doesn't pile up blank lines.
  chain
    .insertContentAt(request.from, [{ type: 'blockMath', attrs: { latex } }, { type: 'paragraph' }])
    .run()
}

// After cancelling, put the cursor back where it was so typing continues
// in the notes rather than nowhere.
export function cancelMathEdit(editor: Editor, request: MathEditRequest): void {
  if (request.mode === 'insert') {
    editor.commands.setTextSelection({ from: request.from, to: request.to })
    focusEditorNow(editor)
    return
  }
  const node = editor.state.doc.nodeAt(request.pos)
  const after = request.pos + (node?.nodeSize ?? 0)
  editor.commands.command(({ tr }) => {
    tr.setSelection(Selection.near(tr.doc.resolve(after)))
    return true
  })
  focusEditorNow(editor)
}

// Notion's shortcut for a new inline equation. A fixed editor shortcut like
// Ctrl+B, rather than an entry in keybindings.json (which is for app-level
// actions like slide navigation).
export const MathEditing = Extension.create<MathEditingOptions>({
  name: 'mathEditing',

  addOptions() {
    return { onOpenMathEditor: () => {} }
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Shift-e': () => {
        this.options.onOpenMathEditor(requestInlineMath(this.editor))
        return true
      }
    }
  }
})
