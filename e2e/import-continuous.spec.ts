import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseNotesDocument } from '../src/notes-format'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('continuous mode (the default) starts every slide empty until you snip something', async () => {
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
  await window.setViewportSize({ width: 1280, height: 800 })

  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  // Continuous is the default - import without touching the mode radios.
  await expect(window.getByLabel(/Continuous notes/)).toBeChecked()
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // Every slide section exists (for navigation), but none is pre-filled.
  const headings = window.locator('.slide-section-heading')
  await expect(headings.first()).toHaveText('Slide 1')
  expect(await headings.count()).toBeGreaterThan(1)
  await expect(window.locator('.slide-section-image')).toHaveCount(0)
  await expect(window.locator('.slide-section-quote')).toHaveCount(0)

  // Snip a region from slide 1 - only that slide should end up with content.
  await window.getByRole('button', { name: 'Snip' }).click()
  const frameBox = await window.locator('.slide-viewer-frame').boundingBox()
  if (!frameBox) throw new Error('slide-viewer-frame has no bounding box')

  const from = { x: frameBox.x + frameBox.width * 0.15, y: frameBox.y + frameBox.height * 0.15 }
  const to = { x: frameBox.x + frameBox.width * 0.6, y: frameBox.y + frameBox.height * 0.55 }
  await window.mouse.move(from.x, from.y)
  await window.mouse.down()
  await window.mouse.move(to.x, to.y, { steps: 10 })
  await window.mouse.up()

  await expect(window.locator('.note-image')).toBeVisible()

  await app.close()

  const coursePath = join(libraryRoot, 'CS4451')
  const markdown = readFileSync(join(coursePath, 'Lecture 3.md'), 'utf-8')
  const doc = parseNotesDocument(markdown)

  expect(doc.mode).toBe('continuous')

  const slide1 = doc.slides.find((slide) => slide.page === 1)
  const slide2 = doc.slides.find((slide) => slide.page === 2)

  expect(slide1?.imagePath).toBe('')
  expect(slide1?.extractedText).toBe('')
  expect(slide1?.notes).toMatch(/^!\[snip from slide 1\]\(assets\/.+\.png\)$/)

  expect(slide2?.imagePath).toBe('')
  expect(slide2?.extractedText).toBe('')
  expect(slide2?.notes).toBe('')
})
