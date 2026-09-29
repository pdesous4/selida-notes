import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('switching between two courses via the library switcher preserves notes', async () => {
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
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  await window.locator('#slide-section-1 .slide-section-notes').click()
  await window.keyboard.type('note taken in CS4451')
  await expect(window.locator('#slide-section-1 .slide-section-notes')).toContainText(
    'note taken in CS4451'
  )

  // Switch to importing a second, different course - the switcher shows
  // the currently open course/deck on its trigger button.
  await window.getByRole('button', { name: /CS4451/ }).click()
  await window.getByRole('button', { name: 'Import a new deck...' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('MATH200')
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await expect(window.getByRole('button', { name: /MATH200/ })).toBeVisible()

  // Switch back to CS4451 through the course/deck tree, not by re-importing.
  await window.getByRole('button', { name: /MATH200/ }).click()
  const panel = window.locator('.library-switcher-panel')
  await panel.getByRole('button', { name: 'CS4451', exact: true }).click()
  await panel.getByRole('button', { name: 'Lecture 3', exact: true }).click()

  await expect(window.getByRole('button', { name: /CS4451/ })).toBeVisible()
  await expect(window.locator('#slide-section-1 .slide-section-notes')).toContainText(
    'note taken in CS4451'
  )

  await app.close()
})

test('canceling "import a new deck" returns to the deck you were on', async () => {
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
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  await window.getByRole('button', { name: /CS4451/ }).click()
  await window.getByRole('button', { name: 'Import a new deck...' }).click()
  await expect(window.getByPlaceholder('Course name (e.g. CS101)')).toBeVisible()

  await window.getByRole('button', { name: 'Cancel' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of')

  await app.close()
})
