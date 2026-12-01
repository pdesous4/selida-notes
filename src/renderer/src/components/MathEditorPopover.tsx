import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Editor } from '@tiptap/core'
import katex from 'katex'
import {
  applyLatexCommand,
  filterLatexCommands,
  findCommandPrefix,
  nextPlaceholder,
  type LatexCommand
} from '../lib/latex-suggestions'
import {
  cancelMathEdit,
  commitMathEdit,
  latexSaveError,
  type MathEditRequest
} from '../tiptap/math-editing'

interface MathEditorPopoverProps {
  editor: Editor
  request: MathEditRequest
  onClose: () => void
}

const GAP = 6
const MARGIN = 8

// Rendering every suggestion's preview on every keystroke would be wasted
// work - they never change.
const previewCache = new Map<string, string>()
function suggestionPreview(cmd: LatexCommand): string {
  let html = previewCache.get(cmd.example)
  if (html === undefined) {
    html = katex.renderToString(cmd.example, { throwOnError: false })
    previewCache.set(cmd.example, html)
  }
  return html
}

// Half-typed LaTeX ("\su", "\frac{a") is invalid most of the time while
// typing, so an error only replaces the preview after a short pause.
const ERROR_DELAY_MS = 600

function renderPreview(latex: string, block: boolean): { html: string } | { error: string } {
  try {
    return { html: katex.renderToString(latex, { throwOnError: true, displayMode: block }) }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { error: message.replace(/^KaTeX parse error: /, '') }
  }
}

// Where the popover should point: the equation being edited, or the cursor
// a new one will be inserted at.
function anchorRect(editor: Editor, request: MathEditRequest): DOMRect | null {
  try {
    if (request.mode === 'edit') {
      const dom = editor.view.nodeDOM(request.pos)
      if (dom instanceof HTMLElement) return dom.getBoundingClientRect()
      return null
    }
    const { left, right, top, bottom } = editor.view.coordsAtPos(request.from)
    return new DOMRect(left, top, right - left, bottom - top)
  } catch {
    return null
  }
}

// Notion-style equation editor: a small popover next to the equation with
// a LaTeX input, a live preview, and "\command" autocomplete. Enter saves,
// Esc cancels, clicking anywhere else also saves (so a half-finished edit
// is never silently thrown away).
export function MathEditorPopover({
  editor,
  request,
  onClose
}: MathEditorPopoverProps): React.JSX.Element {
  const block = request.kind === 'block'
  const [latex, setLatex] = useState(request.latex)
  const [caret, setCaret] = useState(request.latex.length)
  // The highlighted suggestion, remembered per query: once the typed
  // "\command" changes, the list is new and the highlight starts back at
  // its best match.
  const [highlight, setHighlight] = useState({ queryKey: '', index: 0 })
  // Esc on an open suggestion list hides it for that one "\command" only;
  // typing a new backslash brings suggestions back.
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)

  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const pendingCaret = useRef<number | null>(null)

  const prefix = findCommandPrefix(latex, caret)
  const suggestions =
    prefix && prefix.start !== dismissedAt ? filterLatexCommands(prefix.query) : []
  const preview = useMemo(() => renderPreview(latex.trim(), block), [latex, block])
  const saveError = latexSaveError(latex)

  // The last preview that rendered cleanly, kept on screen while the
  // current LaTeX is mid-edit and invalid (React's "adjust state while
  // rendering" pattern - no effect or extra render pass needed).
  const [lastGoodHtml, setLastGoodHtml] = useState('')
  if ('html' in preview && preview.html !== lastGoodHtml) setLastGoodHtml(preview.html)
  // Which LaTeX string the error is allowed to show for - set once the
  // student has paused on it, so the error never flickers while typing.
  const [errorShownFor, setErrorShownFor] = useState<string | null>(null)
  const hasError = 'error' in preview
  useEffect(() => {
    if (!hasError) return
    const timer = setTimeout(() => setErrorShownFor(latex), ERROR_DELAY_MS)
    return () => clearTimeout(timer)
  }, [hasError, latex])

  const queryKey = prefix ? `${prefix.start}:${prefix.query}` : ''
  const selected = highlight.queryKey === queryKey ? highlight.index : 0
  function setSelected(index: number): void {
    setHighlight({ queryKey, index })
  }

  // Keep the caret where the last suggestion said it should go, once React
  // has actually put the new text into the textarea.
  useLayoutEffect(() => {
    const input = inputRef.current
    if (input && pendingCaret.current !== null) {
      input.setSelectionRange(pendingCaret.current, pendingCaret.current)
      pendingCaret.current = null
    }
  }, [latex])

  // Grow the input with its content instead of scrolling inside a box one
  // line tall (capped in CSS, past which it does scroll).
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.style.height = 'auto'
    input.style.height = `${input.scrollHeight + 2}px`
  }, [latex])

  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  }, [])

  // Sit just below the anchor (above it if there's no room), clamped to the
  // window. Recomputed on scroll so it follows the equation, and whenever
  // the popover's own height changes (suggestions, multi-line preview).
  const contentKey = `${latex}|${suggestions.length}`
  useLayoutEffect(() => {
    function place(): void {
      const panel = panelRef.current
      const anchor = anchorRect(editor, request)
      if (!panel || !anchor) return
      const { width, height } = panel.getBoundingClientRect()
      const below = anchor.bottom + GAP
      const top =
        below + height + MARGIN <= window.innerHeight || anchor.top - GAP - height < MARGIN
          ? below
          : anchor.top - GAP - height
      const left = Math.min(
        Math.max(MARGIN, anchor.left),
        Math.max(MARGIN, window.innerWidth - width - MARGIN)
      )
      setPosition({ top, left })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [editor, request, contentKey])

  function save(restoreFocus: boolean): boolean {
    if (latexSaveError(latex)) return false
    commitMathEdit(editor, request, latex, restoreFocus)
    onClose()
    return true
  }

  function cancel(): void {
    cancelMathEdit(editor, request)
    onClose()
  }

  // Clicking outside saves - unless the LaTeX can't be saved as-is, in
  // which case the popover stays open rather than dropping the edit.
  // The listener is attached once, so it reads the latest save() (with the
  // latest typed LaTeX) through a ref instead of a stale closure.
  const saveRef = useRef(save)
  useLayoutEffect(() => {
    saveRef.current = save
  })
  useEffect(() => {
    function handleMouseDown(event: MouseEvent): void {
      if (panelRef.current?.contains(event.target as Node)) return
      if (!saveRef.current(false)) {
        event.preventDefault()
        inputRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handleMouseDown, true)
    return () => document.removeEventListener('mousedown', handleMouseDown, true)
  }, [])

  function applySuggestion(cmd: LatexCommand): void {
    if (!prefix) return
    const result = applyLatexCommand(latex, prefix, caret, cmd)
    pendingCaret.current = result.caret
    setLatex(result.text)
    setCaret(result.caret)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (suggestions.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setSelected((selected + 1) % suggestions.length)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setSelected((selected - 1 + suggestions.length) % suggestions.length)
        return
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        applySuggestion(suggestions[selected])
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setDismissedAt(prefix?.start ?? null)
        return
      }
    }
    const input = event.currentTarget
    if (
      event.key === '}' &&
      input.selectionStart === input.selectionEnd &&
      latex[input.selectionStart] === '}'
    ) {
      // Type over a closing brace instead of adding a second one, as code
      // editors do - snippets like \frac{}{} already supplied it, and
      // typing "}" out of habit would otherwise unbalance the equation.
      event.preventDefault()
      const next = input.selectionStart + 1
      input.setSelectionRange(next, next)
      setCaret(next)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      cancel()
    } else if (event.key === 'Enter' && !(event.shiftKey && block)) {
      // Shift+Enter adds a line in a block equation; inline equations stay
      // on one line, since "$...$" can't span lines in the saved Markdown.
      event.preventDefault()
      save(true)
    } else if (event.key === 'Tab' && !event.shiftKey) {
      // Like snippet tab-stops: jump to the next empty "{}" (e.g. from a
      // \frac's numerator to its denominator), or to the end. Also keeps
      // focus inside the popover instead of tabbing out of it.
      event.preventDefault()
      const next = nextPlaceholder(latex, caret) ?? latex.length
      inputRef.current?.setSelectionRange(next, next)
      setCaret(next)
    } else if (event.key === 'Tab') {
      event.preventDefault()
    }
  }

  const listId = 'math-suggestions'
  const title = request.mode === 'edit' ? 'Edit equation' : 'New equation'

  return (
    <div
      ref={panelRef}
      className={'math-popover' + (block ? ' math-popover-block' : '')}
      role="dialog"
      aria-label={title}
      style={
        position
          ? { top: position.top, left: position.left }
          : // Off-screen (not visibility: hidden, which would block focusing the
            // input) for the instant before the first measurement places it.
            { top: -9999, left: -9999 }
      }
    >
      <div className="math-popover-input-row">
        <textarea
          ref={inputRef}
          className="math-popover-input"
          aria-label="LaTeX"
          rows={block ? 2 : 1}
          spellCheck={false}
          placeholder={block ? 'e.g. \\sum_{i=1}^{n} x_i' : 'e.g. \\frac{a}{b}'}
          value={latex}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={suggestions.length > 0}
          aria-controls={listId}
          aria-activedescendant={suggestions.length > 0 ? `${listId}-${selected}` : undefined}
          onChange={(event) => {
            setLatex(event.target.value)
            setCaret(event.target.selectionStart)
          }}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="math-popover-done"
          disabled={saveError !== null}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => save(true)}
        >
          Done
        </button>
      </div>

      {suggestions.length > 0 && (
        <div className="math-suggestions" id={listId} role="listbox" aria-label="LaTeX commands">
          {suggestions.map((cmd, index) => (
            <div
              key={cmd.name}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === selected}
              className={'math-suggestion' + (index === selected ? ' math-suggestion-active' : '')}
              onMouseDown={(event) => {
                event.preventDefault()
                applySuggestion(cmd)
              }}
              onMouseEnter={() => setSelected(index)}
            >
              <span className="math-suggestion-name">\{cmd.name}</span>
              <span
                className="math-suggestion-preview"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: suggestionPreview(cmd) }}
              />
            </div>
          ))}
        </div>
      )}

      <div className="math-popover-preview" aria-live="polite">
        {saveError ? (
          <span className="math-popover-error">{saveError}</span>
        ) : latex.trim().length === 0 ? (
          <span className="math-popover-hint">
            <kbd>\</kbd> for suggestions, <kbd>Tab</kbd> next <kbd>{'{}'}</kbd>, <kbd>Enter</kbd> to
            save, <kbd>Esc</kbd> to cancel
          </span>
        ) : 'error' in preview && errorShownFor === latex && suggestions.length === 0 ? (
          <span className="math-popover-error">{preview.error}</span>
        ) : (
          // KaTeX output is generated from the student's own LaTeX with
          // trust disabled (KaTeX's default), so it can't inject markup.
          // While the LaTeX is mid-edit and invalid, the last good render
          // stays up, dimmed.
          <span
            className={'error' in preview ? 'math-popover-stale' : undefined}
            dangerouslySetInnerHTML={{ __html: 'html' in preview ? preview.html : lastGoodHtml }}
          />
        )}
      </div>
    </div>
  )
}
