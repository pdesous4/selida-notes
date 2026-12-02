import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_2, LECTURE_3 } from './fixtures'

// Drags a real file from disk onto the window at (x, y), the way Explorer
// would. A drop built inside the page can't carry a file path, so this goes
// through the DevTools protocol's drag events instead. With `drop: false`
// it stops while still hovering, to check the overlay.
async function dragFileOnto(
  window: Page,
  filePath: string,
  at: { x: number; y: number },
  { drop }: { drop: boolean } = { drop: true }
): Promise<void> {
  const client = await window.context().newCDPSession(window)
  const data = { items: [], files: [filePath], dragOperationsMask: 1 }
  await client.send('Input.dispatchDragEvent', { type: 'dragEnter', ...at, data })
  await client.send('Input.dispatchDragEvent', { type: 'dragOver', ...at, data })
  if (drop) await client.send('Input.dispatchDragEvent', { type: 'drop', ...at, data })
  await client.detach()
}

async function center(window: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await window.locator(selector).first().boundingBox()
  if (!box) throw new Error(`${selector} has no bounding box`)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// Stubs the native dialogs: the first call picks the library folder, and
// any later call (the deck file dialog) is counted, then picks deckPath.
async function stubDialogs(
  app: ElectronApplication,
  libraryRoot: string,
  deckPath: string
): Promise<void> {
  await app.evaluate(
    ({ dialog }, { libraryRoot, deckPath }) => {
      let call = 0
      ;(globalThis as { deckDialogCalls?: number }).deckDialogCalls = 0
      dialog.showOpenDialog = (async () => {
        call++
        if (call === 1) return { canceled: false, filePaths: [libraryRoot] }
        ;(globalThis as { deckDialogCalls?: number }).deckDialogCalls! += 1
        return { canceled: false, filePaths: [deckPath] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot, deckPath }
  )
}

async function deckDialogCalls(app: ElectronApplication): Promise<number> {
  return app.evaluate(() => (globalThis as { deckDialogCalls?: number }).deckDialogCalls ?? 0)
}

test('dropping a deck onto the window opens the import screen with it chosen', async () => {
  test.setTimeout(240_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()
  await stubDialogs(app, libraryRoot, LECTURE_3)

  const window = await app.firstWindow()
  const appUrl = window.url()
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  expect(await deckDialogCalls(app)).toBe(1)

  // Hovering a deck over the editor shows the overlay.
  const overSlides = await center(window, '.slide-viewer')
  await dragFileOnto(window, LECTURE_2, overSlides, { drop: false })
  await expect(window.locator('.deck-drop-overlay')).toBeVisible()

  // Dropping it opens the import screen with the file chosen and the
  // course you were in filled in - still editable.
  await dragFileOnto(window, LECTURE_2, overSlides)
  await expect(window.locator('.deck-drop-overlay')).toHaveCount(0)
  await expect(window.locator('.dropped-deck-name')).toHaveText('Lecture 2.pdf')
  const courseField = window.getByPlaceholder('Course name (e.g. CS101)')
  await expect(courseField).toHaveValue('CS4451')
  await expect(courseField).toBeEditable()

  // Import uses the dropped file - no file dialog this time.
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.editor-toolbar')).toContainText('Lecture 2.pdf', {
    timeout: 150_000
  })
  expect(await deckDialogCalls(app)).toBe(1)

  // The window never navigated away to the dropped file.
  expect(window.url()).toBe(appUrl)

  await app.close()
})

test('on Home a dropped deck starts with no course, and other files are ignored', async () => {
  test.setTimeout(240_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()
  await stubDialogs(app, libraryRoot, LECTURE_3)

  const window = await app.firstWindow()
  const appUrl = window.url()
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await window.getByRole('button', { name: 'Home' }).click()
  await expect(window.locator('.home-screen')).toBeVisible()

  // A file that isn't a deck: nothing happens, and the window stays put.
  const otherFile = join(mkdtempSync(join(tmpdir(), 'selida-drop-')), 'notes.txt')
  writeFileSync(otherFile, 'not a slide deck')
  const overHome = await center(window, '.home-screen')
  await dragFileOnto(window, otherFile, overHome)
  await expect(window.locator('.home-screen')).toBeVisible()
  expect(window.url()).toBe(appUrl)

  // A deck: the import screen, with the course left for you to choose.
  await dragFileOnto(window, LECTURE_2, overHome)
  await expect(window.locator('.dropped-deck-name')).toHaveText('Lecture 2.pdf')
  await expect(window.getByPlaceholder('Course name (e.g. CS101)')).toHaveValue('')

  // "Choose another file" goes back to the normal file dialog.
  await window.getByRole('button', { name: 'Choose another file' }).click()
  await expect(window.locator('.dropped-deck')).toHaveCount(0)

  // Cancel returns to Home with nothing imported.
  await window.getByRole('button', { name: 'Cancel' }).click()
  await expect(window.locator('.home-screen')).toBeVisible()
  expect(await deckDialogCalls(app)).toBe(1)

  await app.close()
})
