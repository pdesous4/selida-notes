import { app } from 'electron'
import { join } from 'path'
import { promises as fs } from 'fs'
import { KEYBINDING_ACTIONS, type KeybindingOverrides } from '../shared/keybindings'

// A separate file from config.json, deliberately: config.json is internal
// app state nobody should need to touch, while this one is meant to be
// opened in a text editor.
export function keybindingsFilePath(): string {
  return join(app.getPath('userData'), 'keybindings.json')
}

function defaultsFileContent(): string {
  const defaults: Record<string, string> = {}
  for (const action of KEYBINDING_ACTIONS) defaults[action.id] = action.defaultBinding
  return `${JSON.stringify(defaults, null, 2)}\n`
}

function sanitizeOverrides(parsed: unknown): KeybindingOverrides {
  if (typeof parsed !== 'object' || parsed === null) return {}

  const overrides: KeybindingOverrides = {}
  for (const [id, binding] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof binding === 'string') overrides[id] = binding
  }
  return overrides
}

// Reads the user's overrides, creating the file pre-filled with the current
// defaults on first run so opening it in a text editor shows exactly what
// can be changed, not an empty object. Falls back to the defaults (rather
// than crashing) if the file is missing or has been hand-edited into
// invalid JSON.
export async function readOrCreateKeybindings(): Promise<KeybindingOverrides> {
  const path = keybindingsFilePath()

  try {
    const raw = await fs.readFile(path, 'utf-8')
    return sanitizeOverrides(JSON.parse(raw))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      await fs.writeFile(path, defaultsFileContent(), 'utf-8')
      return {}
    }
    console.error(`Failed to read keybindings.json, using defaults: ${error}`)
    return {}
  }
}
