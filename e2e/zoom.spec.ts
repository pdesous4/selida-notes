import { test, expect, type ElectronApplication } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createUserDataDir, launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

// Sends Ctrl+<key> the way a real keyboard does. Playwright's own keyboard
// goes through the DevTools protocol, which skips Electron's
// before-input-event - where the zoom keys are handled - so it can't
// exercise them.
async function pressCtrl(app: ElectronApplication, keyCode: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, keyCode) => {
    const { webContents } = BrowserWindow.getAllWindows()[0]
    webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers: ['control'] })
    webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers: ['control'] })
  }, keyCode)
}

// One notch of Ctrl+mouse wheel, up (zoom in) or down (zoom out).
async function ctrlWheel(app: ElectronApplication, direction: 'up' | 'down'): Promise<void> {
  await app.evaluate(({ BrowserWindow }, direction) => {
    const { webContents } = BrowserWindow.getAllWindows()[0]
    webContents.sendInputEvent({
      type: 'mouseWheel',
      x: 200,
      y: 200,
      deltaX: 0,
      deltaY: direction === 'up' ? 120 : -120,
      wheelTicksY: direction === 'up' ? 1 : -1,
      modifiers: ['control']
    })
  }, direction)
}

async function zoomFactor(app: ElectronApplication): Promise<number> {
  return app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.getZoomFactor()
  )
}

test('Ctrl+Plus/Minus/0 zoom the whole app, the level shows and survives a restart', async () => {
  test.setTimeout(240_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const userDataDir = createUserDataDir()
  const app = await launchIsolatedApp(userDataDir)
  await app.evaluate(
    ({ dialog }, { libraryRoot, deckPath }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return call === 1
          ? { canceled: false, filePaths: [libraryRoot] }
          : { canceled: false, filePaths: [deckPath] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot, deckPath: LECTURE_3 }
  )

  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // At 100% there's no indicator.
  const indicator = window.locator('.zoom-indicator')
  expect(await zoomFactor(app)).toBe(1)
  await expect(indicator).toHaveCount(0)

  // Zooming with focus in the notes zooms the app and types nothing.
  await window.locator('#slide-section-1 .slide-section-notes').click()
  await window.keyboard.type('Before zooming.')
  await pressCtrl(app, '=')
  await pressCtrl(app, '=')
  await expect(indicator).toHaveText('125%')
  expect(await zoomFactor(app)).toBe(1.25)
  await pressCtrl(app, '-')
  await expect(indicator).toHaveText('110%')
  expect(await zoomFactor(app)).toBe(1.1)
  await expect(window.locator('#slide-section-1 .slide-section-notes')).toHaveText(
    'Before zooming.'
  )

  // Ctrl+0 goes back to 100%.
  await pressCtrl(app, '=')
  await pressCtrl(app, '0')
  await expect(indicator).toHaveCount(0)
  expect(await zoomFactor(app)).toBe(1)

  // Ctrl+mouse wheel steps the same way.
  await ctrlWheel(app, 'up')
  await expect(indicator).toHaveText('110%')
  await ctrlWheel(app, 'down')
  await expect(indicator).toHaveCount(0)

  // The level is remembered across a restart, indicator included.
  await pressCtrl(app, '-')
  await expect(indicator).toHaveText('90%')
  await app.close()

  const reopened = await launchIsolatedApp(userDataDir)
  const reopenedWindow = await reopened.firstWindow()
  const reopenedIndicator = reopenedWindow.locator('.zoom-indicator')
  await expect(reopenedIndicator).toHaveText('90%', { timeout: 60_000 })
  expect(await zoomFactor(reopened)).toBe(0.9)

  // Clicking the indicator resets to 100%, and that's remembered too.
  await reopenedIndicator.click()
  await expect(reopenedIndicator).toHaveCount(0)
  expect(await zoomFactor(reopened)).toBe(1)

  // The zoom keys are listed in the Hotkeys guide.
  await reopenedWindow.getByRole('button', { name: 'Hotkeys' }).click()
  const guide = reopenedWindow.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await expect(guide).toContainText('Zoom in')
  await expect(guide).toContainText('Ctrl+0')

  await reopened.close()
})
