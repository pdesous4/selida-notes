import { test, expect } from '@playwright/test'
import { mkdtempSync, existsSync, readdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'
const REAL_DECK_2 = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 2.pdf'

test('switching between two courses via Home preserves notes', async () => {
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

  // There's no popup switcher anymore - Home is the only way to browse or
  // switch courses/decks.
  await window.getByRole('button', { name: 'Home' }).click()
  await expect(window.getByRole('heading', { name: 'Selida Notes' })).toBeVisible()
  await window.getByRole('button', { name: 'Import a new deck...' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('MATH200')
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // Back to Home, then into CS4451 through the course/deck tree, not by
  // re-importing.
  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await window.getByRole('button', { name: 'Lecture 3', exact: true }).click()

  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await expect(window.locator('#slide-section-1 .slide-section-notes')).toContainText(
    'note taken in CS4451'
  )

  await app.close()
})

test('canceling "import a new deck" from Home returns to Home', async () => {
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

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'Import a new deck...' }).click()
  await expect(window.getByPlaceholder('Course name (e.g. CS101)')).toBeVisible()

  await window.getByRole('button', { name: 'Cancel' }).click()
  await expect(window.getByRole('heading', { name: 'Selida Notes' })).toBeVisible()
  await expect(window.getByRole('button', { name: 'CS4451', exact: true })).toBeVisible()

  await app.close()
})

test('"Add deck" on a course pre-fills and locks its name, adding to that same course', async () => {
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
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await window.getByRole('button', { name: 'Add a deck to CS4451' }).click()

  const courseInput = window.getByPlaceholder('Course name (e.g. CS101)')
  await expect(courseInput).toHaveValue('CS4451')
  await expect(courseInput).toBeDisabled()
  await expect(window.getByText('Adding a deck to CS4451.')).toBeVisible()

  await app.evaluate(({ dialog }, deckPath) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [deckPath]
    })) as typeof dialog.showOpenDialog
  }, REAL_DECK_2)

  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // Both decks ended up under the same course, not a near-duplicate one.
  await window.getByRole('button', { name: 'Home' }).click()
  await expect(window.getByRole('button', { name: 'CS4451', exact: true })).toHaveCount(1)
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await expect(window.getByRole('button', { name: 'Lecture 2', exact: true })).toBeVisible()
  await expect(window.getByRole('button', { name: 'Lecture 3', exact: true })).toBeVisible()

  await app.close()
})

test('renaming a deck preserves its notes and images; deleting removes its files', async () => {
  test.setTimeout(180_000)

  const userDataDir = mkdtempSync(join(tmpdir(), 'selida-userdata-'))
  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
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

  const notes1 = window.locator('#slide-section-1 .slide-section-notes')
  await notes1.click()
  await window.keyboard.type('some notes to preserve across rename')

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()

  // Rename the deck - only the .md file moves (see library-writer.ts), so
  // its slide images and notes must still resolve correctly afterward.
  await window.getByRole('button', { name: 'Rename Lecture 3' }).click()
  await window.getByLabel('New name').fill('Week 3 Notes')
  await window.getByRole('button', { name: 'Save' }).click()

  await expect(window.getByRole('button', { name: 'Lecture 3', exact: true })).toHaveCount(0)
  const renamedDeckButton = window.getByRole('button', { name: 'Week 3 Notes', exact: true })
  await expect(renamedDeckButton).toBeVisible()

  await renamedDeckButton.click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await expect(notes1).toContainText('some notes to preserve across rename')
  await expect(window.locator('.slide-viewer-image')).toBeVisible()

  // Delete the deck - its notes file and prefixed assets should be gone,
  // but the shared course folder (and other decks in it) untouched.
  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await window.getByRole('button', { name: 'Delete Week 3 Notes' }).click()
  await window.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(window.getByRole('button', { name: 'Week 3 Notes' })).toHaveCount(0)
  await expect(window.getByText('No decks in this course yet.')).toBeVisible()

  const coursePath = join(libraryRoot, 'CS4451')
  expect(existsSync(join(coursePath, 'Week 3 Notes.md'))).toBe(false)
  expect(existsSync(join(coursePath, 'Lecture 3.md'))).toBe(false)
  const remainingAssets = readdirSync(join(coursePath, 'assets')).filter((name) =>
    name.startsWith('Lecture 3-')
  )
  expect(remainingAssets).toEqual([])

  await app.close()
})

test('renaming and deleting a course moves its folder, then removes it', async () => {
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

  await window.getByRole('button', { name: 'Rename CS4451' }).click()
  await window.getByLabel('New name').fill('CS4451-Renamed')
  await window.getByRole('button', { name: 'Save' }).click()
  await expect(window.getByRole('button', { name: 'CS4451', exact: true })).toHaveCount(0)
  await expect(window.getByRole('button', { name: 'CS4451-Renamed', exact: true })).toBeVisible()
  expect(existsSync(join(libraryRoot, 'CS4451'))).toBe(false)
  expect(existsSync(join(libraryRoot, 'CS4451-Renamed'))).toBe(true)

  await window.getByRole('button', { name: 'Delete CS4451-Renamed' }).click()
  await window.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(window.getByRole('button', { name: 'CS4451-Renamed' })).toHaveCount(0)
  await expect(window.getByText('No courses yet.')).toBeVisible()
  expect(existsSync(join(libraryRoot, 'CS4451-Renamed'))).toBe(false)

  await app.close()
})
