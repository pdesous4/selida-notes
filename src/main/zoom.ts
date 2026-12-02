import type { BrowserWindow, Input, WebContents } from 'electron'
import { getZoomFactor, setZoomFactor } from './config'
import { DEFAULT_ZOOM, stepZoom } from '../shared/zoom'

// Whole-app zoom: Ctrl+Plus / Ctrl+Minus / Ctrl+0 (main keyboard row or
// number pad) and Ctrl+mouse wheel, like a browser. Handled here rather
// than in the page so it works on every screen, even with focus in a text
// field, and so the level can be saved and restored on the next launch.
//
// Fixed keys, not keybindings.json entries - like Ctrl+B in the editor,
// they're a convention people expect everywhere.

type ZoomKey = 'in' | 'out' | 'reset'

const WHEEL_NOTCH_MS = 50

function zoomKeyFor(input: Input): ZoomKey | null {
  if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return null
  // The character typed first, so Ctrl and the "+" key work on any layout
  // (on a German keyboard "+" isn't the Equal key)...
  if (input.key === '+' || input.key === '=') return 'in'
  if (input.key === '-') return 'out'
  if (input.key === '0') return 'reset'
  // ...then the physical key, for the number pad and Ctrl+Shift combos
  // that report a different character.
  switch (input.code) {
    case 'Equal':
    case 'NumpadAdd':
      return 'in'
    case 'Minus':
    case 'NumpadSubtract':
      return 'out'
    case 'Digit0':
    case 'Numpad0':
      return 'reset'
    default:
      return null
  }
}

// Sets the zoom, tells the page (for its "110%" indicator) and saves it
// for the next launch.
export async function applyZoom(webContents: WebContents, factor: number): Promise<void> {
  webContents.setZoomFactor(factor)
  // Saved before the page is told, so whenever the indicator shows a
  // level, that level is already on disk - quitting right after zooming
  // can't lose it.
  await setZoomFactor(factor)
  webContents.send('zoom:changed', factor)
}

export function attachZoom(window: BrowserWindow): void {
  const { webContents } = window

  function step(key: ZoomKey): void {
    const current = webContents.getZoomFactor()
    const next = key === 'reset' ? DEFAULT_ZOOM : stepZoom(current, key === 'in' ? 1 : -1)
    if (next !== current) void applyZoom(webContents, next)
  }

  // Before the page sees the key, so it never reaches the notes (and the
  // hidden default menu's own zoom never runs as well).
  webContents.on('before-input-event', (event, input) => {
    const key = zoomKeyFor(input)
    if (key === null) return
    event.preventDefault()
    step(key)
  })

  // Ctrl+mouse wheel. One wheel notch was seen to report this twice in a
  // row, in the same direction (in testing, through Electron's
  // sendInputEvent), which would jump two steps at once - so a repeat in
  // the same direction within WHEEL_NOTCH_MS counts as the same notch.
  // Spinning the wheel still steps along, at most once per WHEEL_NOTCH_MS,
  // and reversing direction always takes effect at once.
  let lastWheel = { direction: '', time: 0 }
  webContents.on('zoom-changed', (_event, direction) => {
    const now = Date.now()
    if (direction === lastWheel.direction && now - lastWheel.time < WHEEL_NOTCH_MS) return
    lastWheel = { direction, time: now }
    step(direction === 'in' ? 'in' : 'out')
  })

  // Every load (the first, and any reload after a renderer crash) starts
  // from the saved level.
  webContents.on('did-finish-load', () => {
    void getZoomFactor().then((factor) => {
      webContents.setZoomFactor(factor)
      webContents.send('zoom:changed', factor)
    })
  })
}
