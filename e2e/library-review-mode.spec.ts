import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'
const REAL_DECK_2 = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 2.pdf'

test('library-wide Review mode covers starred slides across every course, not just one deck', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()

  await app.evaluate(
    ({ dialog }, { libraryRoot }) => {
      dialog.showOpenDialog = (async () => {
        return { canceled: false, filePaths: [libraryRoot] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot }
  )

  async function stubPdfDialog(path: string): Promise<void> {
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = (async () => ({
        canceled: false,
        filePaths: [path]
      })) as typeof dialog.showOpenDialog
    }, path)
  }

  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).click()

  // Deck 1, in course CS4451 - star slide 1.
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await stubPdfDialog(REAL_DECK)
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await window.locator('#slide-section-1 [data-bookmark-toggle]').click()

  // Deck 2, in a *different* course (MATH200) - star slide 1 there too.
  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'Import a new deck...' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('MATH200')
  await stubPdfDialog(REAL_DECK_2)
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await window.locator('#slide-section-1 [data-bookmark-toggle]').click()

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'Review starred slides' }).click()

  const dialog = window.getByRole('dialog', { name: 'Review starred slides' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Starred 1 of 2')
  await expect(dialog).toContainText('CS4451 / Lecture 3 - Slide 1')

  await dialog.getByRole('button', { name: 'Next' }).click()
  await expect(dialog).toContainText('Starred 2 of 2')
  await expect(dialog).toContainText('MATH200 / Lecture 2 - Slide 1')

  await dialog.getByRole('button', { name: 'Go to this slide' }).click()
  await expect(dialog).toHaveCount(0)

  // Landed on the right deck (not just the right slide number) ...
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of')

  // ... and the notes cursor actually followed, not just the viewer.
  await window.keyboard.type('typed after jumping from the library-wide review')
  await expect(window.locator('#slide-section-1 .slide-section-notes')).toContainText(
    'typed after jumping from the library-wide review'
  )

  await app.close()
})

test('Review starred slides says so when there are none yet, across the whole library', async () => {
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
    { libraryRoot, deckPath: REAL_DECK }
  )

  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'Review starred slides' }).click()

  await expect(window.getByRole('dialog', { name: 'Review starred slides' })).toContainText(
    'No starred slides in your library yet.'
  )

  await app.close()
})
