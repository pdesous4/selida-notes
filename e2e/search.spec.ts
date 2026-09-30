import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('search finds matches in extracted text and typed notes, and jumps to the slide', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()

  await app.evaluate(
    ({ dialog }, { libraryRoot, deckPath }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return { canceled: false, filePaths: call === 1 ? [libraryRoot] : [deckPath] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot, deckPath: REAL_DECK }
  )

  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByLabel(/Slide by slide/).check()
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // Slide 2's notes: something typed by the student, searchable later -
  // proving search covers typed notes, not just the pre-filled slide text.
  await window.keyboard.press('Alt+ArrowRight')
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 2 of')
  await window.locator('#slide-section-2 .slide-section-notes').click()
  await window.keyboard.type('remember to review backpropagation before the exam')

  await window.getByRole('button', { name: 'Home' }).click()
  await expect(window.getByRole('heading', { name: 'Selida Notes' })).toBeVisible()

  // Search the deck's pre-filled extracted text (slide 1's subtitle).
  await window.getByPlaceholder('Search your notes...').fill('Linear Regression')
  const extractedResult = window.locator('.search-result', {
    has: window.locator('.search-result-location', { hasText: /Slide 1$/ })
  })
  await expect(extractedResult).toBeVisible()
  await expect(extractedResult).toContainText('CS4451 / Lecture 3')
  await extractedResult.click()

  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // Search the student's own typed notes on slide 2, and confirm clicking
  // the result actually lands on that slide (not just slide 1 again).
  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByPlaceholder('Search your notes...').fill('backpropagation')
  const notesResult = window.locator('.search-result', {
    has: window.locator('.search-result-location', { hasText: /Slide 2$/ })
  })
  await expect(notesResult).toBeVisible()
  await notesResult.click()

  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 2 of', {
    timeout: 150_000
  })
  await expect(window.locator('#slide-section-2 .slide-section-notes')).toContainText(
    'backpropagation'
  )

  // A query with no matches shows an explicit empty state, not a blank list.
  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByPlaceholder('Search your notes...').fill('zzzzznonexistentzzzzz')
  await expect(window.getByText('No matches.')).toBeVisible()

  await app.close()
})
