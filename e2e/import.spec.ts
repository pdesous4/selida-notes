import { test, expect } from '@playwright/test'
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseNotesDocument } from '../src/notes-format'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('imports a real PDF deck into a course folder', async () => {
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

  await expect(window.getByText(/^Done\. Notes file:/)).toBeVisible({ timeout: 150_000 })

  await app.close()

  const coursePath = join(libraryRoot, 'CS4451')
  const notesPath = join(coursePath, 'Lecture 3.md')
  const assetsPath = join(coursePath, 'assets')
  const decksPath = join(coursePath, 'decks')

  const markdown = readFileSync(notesPath, 'utf-8')
  const doc = parseNotesDocument(markdown)

  expect(doc.course).toBe('CS4451')
  expect(doc.deck).toBe('Lecture 3.pdf')
  expect(doc.slides.length).toBeGreaterThan(0)

  const assetFiles = readdirSync(assetsPath)
  expect(assetFiles.length).toBe(doc.slides.length)

  for (const slide of doc.slides) {
    const imageFile = join(coursePath, slide.imagePath)
    expect(statSync(imageFile).size).toBeGreaterThan(0)
    expect(slide.fingerprint).toMatch(/^[0-9a-f]{8}$/)
  }

  expect(readdirSync(decksPath)).toContain('Lecture 3.pdf')
})
