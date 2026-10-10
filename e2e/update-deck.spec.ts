import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseNotesDocument } from '../src/notes-format'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'
const DIFFERENT_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 2.pdf'

async function importDeck(app: Awaited<ReturnType<typeof launchIsolatedApp>>): Promise<string> {
  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))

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

  return libraryRoot
}

async function stubPdfPicker(
  app: Awaited<ReturnType<typeof launchIsolatedApp>>,
  path: string
): Promise<void> {
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [path]
    })) as typeof dialog.showOpenDialog
  }, path)
}

test("updating a deck with the exact same PDF carries over every slide's notes and bookmarks", async () => {
  test.setTimeout(180_000)

  const app = await launchIsolatedApp()
  const libraryRoot = await importDeck(app)
  const window = await app.firstWindow()

  await window.locator('#slide-section-1 .slide-section-notes').click()
  await window.keyboard.type('notes on slide 1')
  await window.locator('#slide-section-1 [data-bookmark-toggle]').click()

  await window.keyboard.press('Alt+ArrowRight')
  await window.keyboard.press('Alt+ArrowRight')
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 3 of')
  await window.locator('#slide-section-3 .slide-section-notes').click()
  await window.keyboard.type('notes on slide 3')

  await stubPdfPicker(app, REAL_DECK)
  await window.getByRole('button', { name: 'Update deck' }).click()

  const dialog = window.getByRole('alertdialog', { name: 'Update this deck' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('47 of 47 slides matched')
  await expect(dialog).toContainText('0 slides are new')
  await expect(dialog).not.toContainText('no longer match')

  await dialog.getByRole('button', { name: 'Update deck', exact: true }).click()
  await expect(dialog).toHaveCount(0)

  const toast = window.getByRole('alert')
  await expect(toast).toContainText('Updated: 47 slide(s) matched, 0 new')

  // Lands back on slide 3, not slide 1 - the update reopens the deck via
  // the same last-opened-page memory any other reopen uses, and slide 3
  // was the page open when the update was started.
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 3 of', {
    timeout: 30_000
  })
  await expect(window.locator('#slide-section-1 .slide-section-notes')).toContainText(
    'notes on slide 1'
  )
  await expect(window.locator('#slide-section-1 [data-bookmark-toggle]')).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expect(window.locator('#slide-section-3 .slide-section-notes')).toContainText(
    'notes on slide 3'
  )

  await app.close()

  const coursePath = join(libraryRoot, 'CS4451')
  expect(existsSync(join(coursePath, 'backups'))).toBe(true)
  expect(readdirSync(join(coursePath, 'backups')).length).toBe(1)
})

test('updating a deck with an unrelated PDF preserves old notes instead of losing them', async () => {
  test.setTimeout(180_000)

  const app = await launchIsolatedApp()
  const libraryRoot = await importDeck(app)
  const window = await app.firstWindow()

  await window.locator('#slide-section-1 .slide-section-notes').click()
  await window.keyboard.type('irreplaceable notes that must survive the update')
  // Forces the typed text past the autosave debounce before reading it
  // back, so this capture of "before" actually includes it - otherwise
  // the comparison below would be against a file that predates the typing.
  await window.keyboard.press('Control+s')
  await expect(async () => {
    expect(readFileSync(join(libraryRoot, 'CS4451', 'Lecture 3.md'), 'utf-8')).toContain(
      'irreplaceable notes that must survive the update'
    )
  }).toPass()

  const beforeUpdate = readFileSync(join(libraryRoot, 'CS4451', 'Lecture 3.md'), 'utf-8')

  await stubPdfPicker(app, DIFFERENT_DECK)
  await window.getByRole('button', { name: 'Update deck' }).click()

  const dialog = window.getByRole('alertdialog', { name: 'Update this deck' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('0 of')
  await expect(dialog).toContainText('no longer match anything in the revised deck')

  await dialog.getByRole('button', { name: 'Update deck', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 30_000
  })

  await app.close()

  const coursePath = join(libraryRoot, 'CS4451')
  const notesPath = join(coursePath, 'Lecture 3.md')
  const updated = readFileSync(notesPath, 'utf-8')
  const doc = parseNotesDocument(updated)

  // The old notes are still in the file somewhere, not gone.
  expect(updated).toContain('irreplaceable notes that must survive the update')

  // Specifically, in a trailing section rather than silently appended to
  // whatever slide 1 happens to be now.
  const trailing = doc.slides[doc.slides.length - 1]
  expect(trailing.notes).toContain('irreplaceable notes that must survive the update')
  expect(trailing.imagePath).toBe('')

  // A backup of the pre-update file exists and still has the original
  // content, independent of anything the merge did.
  const backupDir = join(coursePath, 'backups')
  const backupFiles = readdirSync(backupDir)
  expect(backupFiles.length).toBe(1)
  const backedUp = readFileSync(join(backupDir, backupFiles[0]), 'utf-8')
  expect(backedUp).toBe(beforeUpdate)
})
