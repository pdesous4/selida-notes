import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('formatting, lists, highlights, tables, and bookmarks persist through save and reload', async () => {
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

  await window.keyboard.type('Regular ')
  await window.keyboard.press('Control+b')
  await window.keyboard.type('bold')
  await window.keyboard.press('Control+b')
  await window.keyboard.type(' ')
  await window.keyboard.press('Control+i')
  await window.keyboard.type('italic')
  await window.keyboard.press('Control+i')
  await window.keyboard.press('Enter')

  await window.keyboard.type('- first item')
  await window.keyboard.press('Enter')
  await window.keyboard.type('second item')
  await window.keyboard.press('Enter')
  await window.keyboard.press('Enter')

  // Regression: selecting already-typed text, applying a mark via the
  // bubble menu, then continuing with native cursor commands (End, Enter)
  // used to silently delete the just-formatted text - see the
  // runOnMouseDown comment in NotesEditor.tsx.
  await window.keyboard.type('highlight me')
  await window.keyboard.press('Shift+Home')
  await window.getByRole('button', { name: 'Highlight' }).click()
  await window.keyboard.press('End')
  await window.keyboard.press('Enter')

  // "/" slash menu: block-level inserts that have no typing shortcut.
  await window.keyboard.type('/table')
  await window.getByText('3x3 table with a header row').waitFor()
  await window.keyboard.press('Enter')

  await window.locator('#slide-section-1 [data-bookmark-toggle]').click()

  await expect(notes1.locator('strong')).toHaveText('bold')
  await expect(notes1.locator('em')).toHaveText('italic')
  await expect(notes1.locator('li')).toHaveText(['first item', 'second item'])
  await expect(notes1.locator('mark')).toHaveText('highlight me')
  await expect(notes1.locator('table')).toBeVisible()
  await expect(window.locator('#slide-section-1 [data-bookmark-toggle]')).toHaveAttribute(
    'aria-pressed',
    'true'
  )

  await app.close()

  const notesPath = join(libraryRoot, 'CS4451', 'Lecture 3.md')
  const savedMarkdown = readFileSync(notesPath, 'utf-8')
  expect(savedMarkdown).toContain('<!-- slide: page=1 fp="189e792b" bookmarked -->')
  expect(savedMarkdown).toContain('Regular **bold** *italic*')
  expect(savedMarkdown).toContain('- first item')
  expect(savedMarkdown).toContain('- second item')
  expect(savedMarkdown).toContain('==highlight me==')
  expect(savedMarkdown).toContain('| --- | --- | --- |')

  // Reopen the same deck (same userData, so it's remembered as last-opened)
  // and confirm everything actually reconstructs from the saved file.
  const app2 = await launchIsolatedApp(userDataDir)
  const window2 = await app2.firstWindow()
  await expect(window2.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  const reopenedNotes1 = window2.locator('#slide-section-1 .slide-section-notes')
  await expect(reopenedNotes1.locator('strong')).toHaveText('bold')
  await expect(reopenedNotes1.locator('em')).toHaveText('italic')
  await expect(reopenedNotes1.locator('li')).toHaveText(['first item', 'second item'])
  await expect(reopenedNotes1.locator('mark')).toHaveText('highlight me')
  await expect(reopenedNotes1.locator('table')).toBeVisible()
  await expect(window2.locator('#slide-section-1 [data-bookmark-toggle]')).toHaveAttribute(
    'aria-pressed',
    'true'
  )

  await app2.close()
})

test('math equations persist through save and reload', async () => {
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
  await window.keyboard.type('/math')
  await window.getByText('Block equation, rendered with KaTeX').waitFor()
  await window.keyboard.press('Enter')
  await window.getByLabel('LaTeX for the equation').fill('E = mc^2')
  await window.getByRole('button', { name: 'Insert', exact: true }).click()

  await expect(notes1.locator('.katex')).toBeVisible()

  await app.close()

  const notesPath = join(libraryRoot, 'CS4451', 'Lecture 3.md')
  const savedMarkdown = readFileSync(notesPath, 'utf-8')
  expect(savedMarkdown).toContain('$$\nE = mc^2\n$$')

  const app2 = await launchIsolatedApp(userDataDir)
  const window2 = await app2.firstWindow()
  await expect(window2.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await expect(window2.locator('#slide-section-1 .slide-section-notes .katex')).toBeVisible()

  await app2.close()
})
