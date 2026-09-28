import { test, expect } from '@playwright/test'
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseNotesDocument } from '../src/notes-format'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('imports a real PDF deck, prefills notes, and syncs the cursor to the current slide', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))

  const app = await launchIsolatedApp()

  // The app drives folder/file choice through native dialogs, which
  // Playwright cannot click - stub them in the main process instead.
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

  // The import screen gives way to the split-view editor once writing finishes.
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  const coursePath = join(libraryRoot, 'CS4451')
  const assetsPath = join(coursePath, 'assets')
  const decksPath = join(coursePath, 'decks')

  // Slide sections are prefilled with the slide image and its extracted text.
  const headings = window.locator('.slide-section-heading')
  await expect(headings.first()).toHaveText('Slide 1')
  expect(await headings.count()).toBeGreaterThan(1)
  await expect(window.locator('.slide-section-quote').first()).not.toBeEmpty()

  // Advancing the slide moves the cursor to that slide's section (item 4):
  // typing right after clicking Next should land in slide 2's notes, not slide 1's.
  await window.getByRole('button', { name: 'Next' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 2 of')
  await window.keyboard.type('Professor mentioned this is on the exam.')

  // Close immediately, without waiting for the debounced autosave, to prove
  // the close-time flush (not the debounce) is what saves this text.
  await app.close()

  const markdown = readFileSync(join(coursePath, 'Lecture 3.md'), 'utf-8')
  const doc = parseNotesDocument(markdown)

  expect(doc.course).toBe('CS4451')
  expect(doc.deck).toBe('Lecture 3.pdf')
  expect(doc.slides.length).toBeGreaterThan(1)

  const slide1 = doc.slides.find((slide) => slide.page === 1)
  const slide2 = doc.slides.find((slide) => slide.page === 2)
  expect(slide1?.notes).toBe('')
  expect(slide2?.notes).toBe('Professor mentioned this is on the exam.')

  const assetFiles = readdirSync(assetsPath)
  expect(assetFiles.length).toBe(doc.slides.length)

  for (const slide of doc.slides) {
    expect(statSync(join(coursePath, slide.imagePath)).size).toBeGreaterThan(0)
    expect(slide.fingerprint).toMatch(/^[0-9a-f]{8}$/)
  }

  expect(readdirSync(decksPath)).toContain('Lecture 3.pdf')
})
