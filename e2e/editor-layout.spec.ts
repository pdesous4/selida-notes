import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

// Visual bugs the other tests couldn't see, because they check the saved
// Markdown rather than what's on screen.
test('the toolbar never covers the notes, and bold text and headings look bold', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()
  await app.evaluate(
    ({ dialog }, { libraryRoot, deckPath }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return { canceled: false, filePaths: [call === 1 ? libraryRoot : deckPath] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot, deckPath: LECTURE_3 }
  )

  // Deliberately a narrow window (the app's old default size): the old
  // floating toolbar only overlapped when the window was narrower than the
  // toolbar plus the slide panel.
  const window = await app.firstWindow()
  await window.setViewportSize({ width: 900, height: 670 })
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  const toolbar = await window.locator('.editor-toolbar').boundingBox()
  const firstSection = await window.locator('#slide-section-1').boundingBox()
  if (!toolbar || !firstSection) throw new Error('missing layout boxes')
  expect(firstSection.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height)
  await expect(window.getByRole('button', { name: 'Hotkeys' })).toBeVisible()

  const notes = window.locator('#slide-section-1 .slide-section-notes')
  await notes.click()
  await window.keyboard.type('### Key idea')
  await window.keyboard.press('Enter')
  await window.keyboard.type('plain ')
  await window.keyboard.press('Control+b')
  await window.keyboard.type('important')
  await window.keyboard.press('Control+b')

  const weight = (selector: string): Promise<number> =>
    notes
      .locator(selector)
      .first()
      .evaluate((el) => Number(getComputedStyle(el).fontWeight))
  expect(await weight('strong')).toBeGreaterThanOrEqual(600)
  expect(await weight('h3')).toBeGreaterThanOrEqual(600)
  expect(await weight('p')).toBeLessThan(600)

  await app.close()
})
