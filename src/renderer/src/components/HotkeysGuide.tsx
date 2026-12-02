import { useState } from 'react'
import { Keyboard } from 'lucide-react'
import { KEYBINDING_ACTIONS, type ResolvedKeybindings } from '../../../shared/keybindings'
import { useModalFocusTrap } from '../hooks/use-modal-focus-trap'

// Shortcuts that work everywhere but aren't keybindings.json entries (see
// main/zoom.ts), listed after the configurable ones so they're findable.
const FIXED_SHORTCUTS = [
  { label: 'Zoom in', keys: 'Ctrl++' },
  { label: 'Zoom out', keys: 'Ctrl+-' },
  { label: 'Reset zoom', keys: 'Ctrl+0' }
]

interface HotkeysGuideProps {
  keybindings: ResolvedKeybindings
  configFilePath: string | null
}

// Split out from HotkeysGuide so it only mounts while actually open - the
// focus trap's "remember what had focus, restore it on unmount" logic
// needs to run on this dialog's own mount/unmount, not on the
// always-rendered trigger button's.
function HotkeysGuideDialog({
  keybindings,
  configFilePath,
  onClose
}: HotkeysGuideProps & { onClose: () => void }): React.JSX.Element {
  const containerRef = useModalFocusTrap<HTMLDivElement>(onClose)

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={containerRef}
        className="modal-panel hotkeys-guide-panel"
        role="dialog"
        aria-label="Keyboard shortcuts"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Keyboard shortcuts</h2>
        <ul className="hotkeys-guide-list">
          {KEYBINDING_ACTIONS.map((action) => (
            <li key={action.id}>
              <span>{action.label}</span>
              <kbd>{keybindings[action.id]}</kbd>
            </li>
          ))}
          {FIXED_SHORTCUTS.map(({ label, keys }) => (
            <li key={label}>
              <span>{label}</span>
              <kbd>{keys}</kbd>
            </li>
          ))}
        </ul>
        {configFilePath && (
          <p className="hotkeys-guide-hint">
            To customize, edit <code>{configFilePath}</code> and restart the app.
          </p>
        )}
        <div className="modal-actions">
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

// Always reads from the resolved keybindings (defaults merged with the
// user's overrides), so it shows what's actually bound, not just the
// defaults - a user who has customized keybindings.json won't see a guide
// that's lying to them.
export function HotkeysGuide({
  keybindings,
  configFilePath
}: HotkeysGuideProps): React.JSX.Element {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        className="toolbar-button hotkeys-guide-trigger"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <Keyboard size={16} aria-hidden="true" />
        Hotkeys
      </button>
      {open && (
        <HotkeysGuideDialog
          keybindings={keybindings}
          configFilePath={configFilePath}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
