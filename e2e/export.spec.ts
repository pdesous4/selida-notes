import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync, existsSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'
const REAL_DECK_2 = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 2.pdf'

test('exporting a deck writes a readable Markdown file to exports/, invisible as a deck itself', async () => {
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
  await window.getByLabel(/Slide by slide/).check()
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  await window.locator('#slide-section-1 .slide-section-notes').click()
  await window.keyboard.type('notes that should show up in the export')

  await window.getByRole('button', { name: 'Export' }).click()

  const toast = window.getByRole('alert')
  await expect(toast).toContainText('Exported to')
  await expect(toast).toContainText(join('exports', 'Lecture 3.md'))

  await app.close()

  const exportPath = join(libraryRoot, 'CS4451', 'exports', 'Lecture 3.md')
  expect(existsSync(exportPath)).toBe(true)
  const exported = readFileSync(exportPath, 'utf-8')
  expect(exported).toContain('# CS4451 - Lecture 3')
  expect(exported).toContain('## Slide 1')
  expect(exported).toContain('![slide 1](../assets/')
  expect(exported).toContain('notes that should show up in the export')
  // Not the internal format - no machine-readable markers, since nothing
  // reads an export back in.
  expect(exported).not.toContain('<!-- slide:')
  expect(exported).not.toContain('selida:')
})

test('the exports/ folder never shows up as a deck on Home', async () => {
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

  await window.getByRole('button', { name: 'Export' }).click()
  await expect(window.getByRole('alert')).toContainText('Exported to')

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()

  await expect(window.getByRole('button', { name: 'Lecture 3', exact: true })).toBeVisible()
  await expect(window.getByRole('button', { name: 'exports' })).toHaveCount(0)

  await app.close()
})

test('exporting a course merges every deck into one file', async () => {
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
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await stubPdfDialog(REAL_DECK)
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await window.locator('#slide-section-1 .slide-section-notes').click()
  await window.keyboard.type('notes from Lecture 3')

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'Import a new deck...' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await stubPdfDialog(REAL_DECK_2)
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await window.locator('#slide-section-1 .slide-section-notes').click()
  await window.keyboard.type('notes from Lecture 2')

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'Export CS4451' }).click()

  const toast = window.getByRole('alert')
  await expect(toast).toContainText('Exported to')
  await expect(toast).toContainText(join('exports', 'CS4451 - all decks.md'))

  await app.close()

  const exportPath = join(libraryRoot, 'CS4451', 'exports', 'CS4451 - all decks.md')
  const exported = readFileSync(exportPath, 'utf-8')
  expect(exported).toContain('# CS4451 - Lecture 3')
  expect(exported).toContain('notes from Lecture 3')
  expect(exported).toContain('# CS4451 - Lecture 2')
  expect(exported).toContain('notes from Lecture 2')
})
