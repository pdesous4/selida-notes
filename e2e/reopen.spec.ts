import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createUserDataDir, launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('closing and reopening the app returns to the same deck with notes intact', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const userDataDir = createUserDataDir()

  const firstRun = await launchIsolatedApp(userDataDir)
  await firstRun.evaluate(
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

  const firstWindow = await firstRun.firstWindow()
  await firstWindow.getByRole('button', { name: 'Choose library folder' }).click()
  await firstWindow.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await firstWindow.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(firstWindow.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  await firstWindow.locator('.slide-section-notes').first().click()
  await firstWindow.keyboard.type('Remember to review this before the midterm.')

  await firstRun.close()

  const secondRun = await launchIsolatedApp(userDataDir)
  const secondWindow = await secondRun.firstWindow()

  // Should land directly in the editor - no "choose library" or "import" screen.
  await expect(secondWindow.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 30_000
  })
  await expect(secondWindow.getByRole('button', { name: 'Choose library folder' })).toHaveCount(0)
  await expect(secondWindow.locator('.slide-section-notes').first()).toContainText(
    'Remember to review this before the midterm.'
  )

  await secondRun.close()
})

test('closing and reopening the app returns to the same slide, not always slide 1', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const userDataDir = createUserDataDir()

  const firstRun = await launchIsolatedApp(userDataDir)
  await firstRun.evaluate(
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

  const firstWindow = await firstRun.firstWindow()
  await firstWindow.getByRole('button', { name: 'Choose library folder' }).click()
  await firstWindow.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await firstWindow.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(firstWindow.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  await firstWindow.keyboard.press('Alt+ArrowRight')
  await firstWindow.keyboard.press('Alt+ArrowRight')
  await firstWindow.keyboard.press('Alt+ArrowRight')
  await firstWindow.keyboard.press('Alt+ArrowRight')
  await expect(firstWindow.locator('.slide-viewer-controls')).toContainText('Slide 5 of')

  await firstRun.close()

  const secondRun = await launchIsolatedApp(userDataDir)
  const secondWindow = await secondRun.firstWindow()

  await expect(secondWindow.locator('.slide-viewer-controls')).toContainText('Slide 5 of', {
    timeout: 30_000
  })

  await secondRun.close()
})

test('going Home and reopening the same deck returns to the same slide, without restarting', async () => {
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

  await window.keyboard.press('Alt+ArrowRight')
  await window.keyboard.press('Alt+ArrowRight')
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 3 of')

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await window.getByRole('button', { name: 'Lecture 3', exact: true }).click()

  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 3 of')

  await app.close()
})
