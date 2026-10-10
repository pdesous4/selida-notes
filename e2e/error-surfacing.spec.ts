import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

async function importDeck(app: Awaited<ReturnType<typeof launchIsolatedApp>>): Promise<void> {
  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))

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
}

test('a failed save shows a toast instead of failing silently', async () => {
  test.setTimeout(180_000)

  const app = await launchIsolatedApp()
  await importDeck(app)
  const window = await app.firstWindow()

  // Replaces the real main-process handler with one that always rejects,
  // the same way the dialog stubs elsewhere simulate a failure that's hard
  // to trigger for real (here, something like a full disk or a permissions
  // error) without actually breaking the test machine.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('notes:writeFile')
    ipcMain.handle('notes:writeFile', () => {
      throw new Error('simulated disk full')
    })
  })

  await window.locator('#slide-section-1 .slide-section-notes').click()
  await window.keyboard.type('this will fail to save')
  // Ctrl+S (saveNow) forces an immediate attempt rather than waiting on
  // the debounce.
  await window.keyboard.press('Control+s')

  const toast = window.getByRole('alert')
  await expect(toast).toContainText("Couldn't save your notes")
  await expect(toast).toContainText('simulated disk full')

  // Dismissable by hand, not just by the auto-dismiss timer.
  await toast.getByRole('button', { name: 'Dismiss' }).click()
  await expect(toast).toHaveCount(0)

  await app.close()
})

test('a failed snip shows a toast instead of failing silently', async () => {
  test.setTimeout(180_000)

  const app = await launchIsolatedApp()
  await importDeck(app)
  const window = await app.firstWindow()
  await window.setViewportSize({ width: 1280, height: 800 })

  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('assets:saveSnip')
    ipcMain.handle('assets:saveSnip', () => {
      throw new Error('simulated permission denied')
    })
  })

  await window.getByRole('button', { name: 'Snip' }).click()
  const box = await window.locator('.slide-viewer-frame').boundingBox()
  if (!box) throw new Error('slide-viewer-frame has no bounding box')

  const from = { x: box.x + box.width * 0.15, y: box.y + box.height * 0.15 }
  const to = { x: box.x + box.width * 0.6, y: box.y + box.height * 0.55 }
  await window.mouse.move(from.x, from.y)
  await window.mouse.down()
  await window.mouse.move(to.x, to.y, { steps: 10 })
  await window.mouse.up()

  const toast = window.getByRole('alert')
  await expect(toast).toContainText("Couldn't save the snipped image")
  await expect(toast).toContainText('simulated permission denied')

  // The image never got inserted, since saving it failed.
  await expect(window.locator('#slide-section-1 .note-image')).toHaveCount(0)

  await app.close()
})
