import { test, expect, type Page } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp, createUserDataDir } from './launch-app'
import { LECTURE_3, LECTURE_2 } from './fixtures'

async function goForward(window: Page, times: number): Promise<void> {
  for (let i = 0; i < times; i++) await window.keyboard.press('Alt+ArrowRight')
}

async function openDeckFromHome(window: Page, deckName: string): Promise<void> {
  await window.getByRole('button', { name: 'Home' }).click()
  const deck = window.getByRole('button', { name: deckName, exact: true })
  // Home remembers which course was expanded, so only expand it if needed.
  if (!(await deck.isVisible())) {
    await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  }
  await deck.click()
}

test('each deck resumes at its own slide when bouncing between lectures, even after a restart', async () => {
  test.setTimeout(240_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const userDataDir = createUserDataDir()
  const app = await launchIsolatedApp(userDataDir)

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
  const position = window.locator('.slide-viewer-controls')
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(position).toContainText('Slide 1 of', { timeout: 150_000 })

  // Lecture 3: go to slide 7.
  await goForward(window, 6)
  await expect(position).toContainText('Slide 7 of')

  // Import Lecture 2 into the same course and go to slide 4.
  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await window.getByRole('button', { name: 'Add a deck to CS4451' }).click()
  await app.evaluate(({ dialog }, deckPath) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [deckPath]
    })) as typeof dialog.showOpenDialog
  }, LECTURE_2)
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(position).toContainText('Slide 1 of', { timeout: 150_000 })
  await goForward(window, 3)
  await expect(position).toContainText('Slide 4 of')

  // Back to Lecture 3: resumes at 7, not slide 1 (before per-deck memory,
  // only the most recently open deck remembered its slide).
  await openDeckFromHome(window, 'Lecture 3')
  await expect(position).toContainText('Slide 7 of')
  // The notes cursor is there too, not just the slide viewer.
  await window.keyboard.type('resumed lecture 3')
  await expect(window.locator('#slide-section-7 .slide-section-notes')).toContainText(
    'resumed lecture 3'
  )

  // And Lecture 2 still resumes at 4.
  await openDeckFromHome(window, 'Lecture 2')
  await expect(position).toContainText('Slide 4 of')

  await app.close()

  // After a restart the app reopens the last deck (Lecture 2) at its slide,
  // and Lecture 3 still remembers its own.
  const reopened = await launchIsolatedApp(userDataDir)
  const reopenedWindow = await reopened.firstWindow()
  const reopenedPosition = reopenedWindow.locator('.slide-viewer-controls')
  await expect(reopenedPosition).toContainText('Slide 4 of', { timeout: 60_000 })
  await openDeckFromHome(reopenedWindow, 'Lecture 3')
  await expect(reopenedPosition).toContainText('Slide 7 of')

  await reopened.close()
})

test('renaming a deck keeps its remembered slide', async () => {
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
  const position = window.locator('.slide-viewer-controls')
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(position).toContainText('Slide 1 of', { timeout: 150_000 })
  await goForward(window, 4)
  await expect(position).toContainText('Slide 5 of')

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await window.getByRole('button', { name: 'Rename Lecture 3' }).click()
  const nameInput = window.getByRole('dialog').getByRole('textbox')
  await nameInput.fill('Sorting')
  await nameInput.press('Enter')

  await window.getByRole('button', { name: 'Sorting', exact: true }).click()
  await expect(position).toContainText('Slide 5 of')

  await app.close()
})
