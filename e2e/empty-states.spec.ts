import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('expanding a course shows a loading state, not a false "no decks" flash', async () => {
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

  // listDecks over a real course folder resolves near-instantly, too fast
  // to ever actually observe the loading state through normal use -
  // artificially delayed here (the same technique the IPC-failure tests
  // use to simulate something otherwise impractical to trigger for real)
  // so the test can assert on it.
  await app.evaluate(
    ({ ipcMain }, coursePath) => {
      ipcMain.removeHandler('library:listDecks')
      ipcMain.handle('library:listDecks', async () => {
        await new Promise((resolve) => setTimeout(resolve, 1000))
        return [{ coursePath, notesPath: `${coursePath}\\Lecture 3.md`, deckName: 'Lecture 3' }]
      })
    },
    join(libraryRoot, 'CS4451')
  )

  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await expect(window.getByText('Loading...')).toBeVisible()
  await expect(window.getByRole('button', { name: 'Lecture 3', exact: true })).toBeVisible({
    timeout: 10_000
  })
  await expect(window.getByText('Loading...')).toHaveCount(0)

  await app.close()
})
