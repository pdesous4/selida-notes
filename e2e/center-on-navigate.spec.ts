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

// Where a slide section's "SLIDE N" label and the cursor sit, relative to
// the notes pane's visible area (0 = its top edge, paneHeight = its bottom).
async function labelAndCursorInPane(
  window: Page,
  page: number
): Promise<{ labelTop: number; cursorTop: number; cursorBottom: number; paneHeight: number }> {
  return window.evaluate((page) => {
    const scroller = document.querySelector('.notes-editor-scroll')!
    const label = document.querySelector(`#slide-section-${page} .slide-section-heading`)!
    const range = window.getSelection()!.getRangeAt(0)
    let rect = range.getBoundingClientRect()
    if (rect.height === 0) {
      const node = range.startContainer
      const element = node instanceof Element ? node : node.parentElement
      rect = element!.getBoundingClientRect()
    }
    const box = scroller.getBoundingClientRect()
    return {
      labelTop: label.getBoundingClientRect().top - box.top,
      cursorTop: rect.top - box.top,
      cursorBottom: rect.bottom - box.top,
      paneHeight: box.height
    }
  }, page)
}

test('changing slides keeps the slide label in view, unless the section is too tall for both', async () => {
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
  // Slide by slide: every section starts with the slide's image above the
  // cursor, which is what pushed the label off the top when the cursor
  // was simply centred.
  await window.getByLabel(/Slide by slide/).check()
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // Forward and backward: both the label and the cursor are on screen.
  await window.getByRole('button', { name: 'Outline' }).click()
  await window
    .getByRole('dialog', { name: 'Slide outline' })
    .getByRole('button', { name: 'Slide 12', exact: true })
    .click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 12 of')
  let at = await labelAndCursorInPane(window, 12)
  expect(at.labelTop).toBeGreaterThanOrEqual(0)
  expect(at.cursorBottom).toBeLessThanOrEqual(at.paneHeight)

  await window.keyboard.press('Alt+ArrowLeft')
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 11 of')
  at = await labelAndCursorInPane(window, 11)
  expect(at.labelTop).toBeGreaterThanOrEqual(0)
  expect(at.cursorBottom).toBeLessThanOrEqual(at.paneHeight)

  // Make slide 11's section taller than the pane, then come back to it:
  // the cursor wins over the label, and isn't left on the bottom edge.
  for (let i = 0; i < 40; i++) await window.keyboard.press('Enter')
  await window.keyboard.type('Last line of a long set of notes.')
  await window.keyboard.press('Alt+ArrowLeft')
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 10 of')
  await window.keyboard.press('Alt+ArrowRight')
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 11 of')
  at = await labelAndCursorInPane(window, 11)
  expect(at.labelTop).toBeLessThan(0)
  expect(at.cursorTop).toBeGreaterThanOrEqual(0)
  expect(at.cursorBottom).toBeLessThanOrEqual(at.paneHeight * 0.75 + 1)

  await app.close()
})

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
