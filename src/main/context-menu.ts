import { Menu, type BrowserWindow } from 'electron'
import { buildContextMenuTemplate } from './context-menu-template'

// Right-click menu with spelling suggestions and the usual edit commands.
// Spell checking itself is Electron's default (on Windows it uses the OS
// spell checker and its languages); this only adds a way to act on it.
export function attachContextMenu(window: BrowserWindow): void {
  const { webContents } = window
  webContents.on('context-menu', (_event, params) => {
    const template = buildContextMenuTemplate(params, {
      replaceMisspelling: (word) => webContents.replaceMisspelling(word),
      addToDictionary: (word) => webContents.session.addWordToSpellCheckerDictionary(word)
    })
    if (template.length > 0) Menu.buildFromTemplate(template).popup({ window })
  })
}
