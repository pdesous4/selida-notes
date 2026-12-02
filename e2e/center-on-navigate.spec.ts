import { test, expect, type Page } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

// How far the cursor sits from the vertical middle of the notes pane, in px.
async function cursorOffsetFromCenter(window: Page): Promise<number> {
  return window.evaluate(() => {
    const scroller = document.querySelector('.notes-editor-scroll')
    const selection = window.getSelection()
    if (scroller === null || selection === null || selection.rangeCount === 0) {
      throw new Error('no notes pane or no cursor')
    }
    const range = selection.getRangeAt(0)
    // An empty paragraph has no text rect, so fall back to its element.
    let rect = range.getBoundingClientRect()
    if (rect.height === 0) {
      const node = range.startContainer
      const element = node instanceof Element ? node : node.parentElement
      rect = element!.getBoundingClientRect()
    }
    const box = scroller.getBoundingClientRect()
    return Math.abs((rect.top + rect.bottom) / 2 - (box.top + box.height / 2))
  })
}

test('changing slides scrolls the notes so the cursor is centered, not on the edge', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()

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

  const pane = window.locator('.notes-editor-scroll')
  const tolerance = 60

  // Forward, several slides ahead (previously the cursor landed on the
  // bottom edge of the pane).
  await window.getByRole('button', { name: 'Outline' }).click()
  await window
    .getByRole('dialog', { name: 'Slide outline' })
    .getByRole('button', { name: 'Slide 12', exact: true })
    .click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 12 of')
  expect(await cursorOffsetFromCenter(window)).toBeLessThan(tolerance)
  const scrolledTo12 = await pane.evaluate((el) => el.scrollTop)

  // Backward, with Alt+ArrowLeft (previously the top edge).
  for (let i = 0; i < 3; i++) await window.keyboard.press('Alt+ArrowLeft')
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 9 of')
  expect(await cursorOffsetFromCenter(window)).toBeLessThan(tolerance)
  expect(await pane.evaluate((el) => el.scrollTop)).toBeLessThan(scrolledTo12)

  // The section being typed in is marked, and only that one.
  await expect(window.locator('.slide-section-active')).toHaveCount(1)
  await expect(window.locator('#slide-section-9')).toHaveClass(/slide-section-active/)

  await app.close()
})
