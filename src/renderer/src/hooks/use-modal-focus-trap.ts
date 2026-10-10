import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Traps Tab/Shift-Tab focus within the modal while it's open, closes it on
// Escape, and restores focus to whatever had it before the modal opened
// once it closes - none of which a plain backdrop-and-panel div gets for
// free the way a native <dialog> would. Shared by every modal in the app
// (RenamePrompt, ConfirmDeletePrompt, MathPrompt, RecoveryPrompt,
// HotkeysGuide, ReviewMode) so the behavior - and any future fix to it -
// lives in one place instead of six.
export function useModalFocusTrap<T extends HTMLElement>(onClose: () => void): RefObject<T | null> {
  const containerRef = useRef<T>(null)
  // Captured as the useRef initializer, evaluated during this component's
  // first render - not in the effect below, which runs after React commits
  // (by which point a field with autoFocus, like RenamePrompt's or
  // MathPrompt's input, has already moved focus into the modal itself,
  // making it too late to capture the real external trigger).
  const triggerRef = useRef<Element | null>(document.activeElement)
  // Keeps the keydown handler below calling whatever onClose the latest
  // render passed, without that handler needing to be torn down and
  // re-attached (and the "what had focus before this opened" trigger
  // re-captured) on every render that happens to pass a new function
  // identity for onClose.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const trigger = triggerRef.current
    const container = containerRef.current
    const initialFocusable = container?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
    const first = initialFocusable?.[0]
    // Only move focus if nothing inside has already claimed it (e.g. an
    // input with its own autoFocus).
    if (first && !container?.contains(document.activeElement)) {
      first.focus()
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !container) return

      const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      if (items.length === 0) return
      const firstItem = items[0]
      const lastItem = items[items.length - 1]

      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault()
        lastItem.focus()
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault()
        firstItem.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      // By the time this runs (a passive effect, flushed after the browser
      // has already removed the unmounted modal's DOM), the browser itself
      // has reset focus to <body> *unless* something already moved it
      // somewhere more specific first - e.g. Review mode's and the slide
      // outline's "jump to this slide" close the modal and focus the notes
      // editor in the same synchronous click handler, well before this
      // cleanup ever runs. Restoring unconditionally would steal focus
      // back from that onto the trigger button instead - a real bug this
      // guard fixes, caught by a jump-then-type e2e test actually landing
      // the typed text in the editor, not just checking the slide number.
      const nothingElseClaimedFocus =
        document.activeElement === document.body || document.activeElement === null
      if (nothingElseClaimedFocus && trigger instanceof HTMLElement) {
        trigger.focus()
      }
    }
  }, [])

  return containerRef
}
