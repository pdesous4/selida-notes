import { useState } from 'react'
import { KEYBINDING_ACTIONS, type ResolvedKeybindings } from '../../../shared/keybindings'

interface HotkeysGuideProps {
  keybindings: ResolvedKeybindings
  configFilePath: string | null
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
        className="hotkeys-guide-trigger"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        Hotkeys
      </button>
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div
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
            </ul>
            {configFilePath && (
              <p className="hotkeys-guide-hint">
                To customize, edit <code>{configFilePath}</code> and restart the app.
              </p>
            )}
            <button onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </>
  )
}
