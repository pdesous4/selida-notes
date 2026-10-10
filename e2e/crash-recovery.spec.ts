import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createUserDataDir, launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('a renderer crash recovers via reload instead of a dead window, and is logged', async () => {
  test.setTimeout(180_000)

  const userDataDir = createUserDataDir()
  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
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
    { libraryRoot, deckPath: REAL_DECK }
  )

  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // Electron's own testing hook for exactly this - forces the renderer
  // process to die as if it had actually crashed.
  await app.evaluate(({ webContents }) => {
    webContents.getAllWebContents()[0].forcefullyCrashRenderer()
  })

  // The crash invalidates Playwright's CDP session for the old renderer
  // target, even after the main process reloads the same webContents into
  // a fresh process - so recovery is checked through Electron's own API
  // (a second, independent CDP connection to the main process) rather than
  // through the now-dead Page object.
  await expect
    .poll(() => app.evaluate(({ webContents }) => webContents.getAllWebContents()[0].isCrashed()), {
      timeout: 30_000
    })
    .toBe(false)

  await app.close()

  const crashLog = readFileSync(join(userDataDir, 'crash.log'), 'utf-8')
  expect(crashLog).toContain('Renderer process gone')
  expect(crashLog).toContain('reason=crashed')
})
