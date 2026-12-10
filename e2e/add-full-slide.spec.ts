import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseNotesDocument } from '../src/notes-format'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

// Width and height from a PNG's IHDR chunk.
function pngSize(path: string): { width: number; height: number } {
  const bytes = readFileSync(path)
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

function imagePathIn(notes: string | undefined, alt: string): string | undefined {
  const escaped = alt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return notes?.match(new RegExp(`!\\[${escaped}\\]\\(<([^>]+)>\\)`))?.[1]
}

test('adds the whole current slide to the notes, by button and by Alt+F', async () => {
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
  await window.setViewportSize({ width: 1280, height: 800 })

  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // Button, on slide 1.
  await window.getByRole('button', { name: 'Add full slide' }).click()
  await expect(window.locator('#slide-section-1 .note-image')).toHaveCount(1)

  // Shortcut, on slide 2, with the slide panel hidden - there's nothing to
  // drag, so it works without the panel (unlike snip).
  await window.keyboard.press('Alt+ArrowRight')
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 2 of')
  await window.getByRole('button', { name: 'Hide slides' }).click()
  await expect(window.locator('.slide-viewer')).toHaveCount(0)
  await window.keyboard.press('Alt+F')
  await expect(window.locator('#slide-section-2 .note-image')).toHaveCount(1)
  // Typing still lands after the image.
  await window.keyboard.type('after the slide')
  await expect(window.locator('#slide-section-2')).toContainText('after the slide')

  await app.close()

  const coursePath = join(libraryRoot, 'CS4451')
  const doc = parseNotesDocument(readFileSync(join(coursePath, 'Lecture 3.md'), 'utf-8'))

  for (const page of [1, 2]) {
    const notes = doc.slides.find((slide) => slide.page === page)?.notes
    const imagePath = imagePathIn(notes, `snip from slide ${page}`)
    expect(imagePath, `slide ${page} notes: ${notes}`).toMatch(
      new RegExp(`^assets/Lecture 3-snip-${page}-\\d+\\.png$`)
    )
    if (!imagePath) continue

    // A copy of the whole slide, at the slide image's full size.
    const slideImage = join(coursePath, 'assets', `Lecture 3-00${page}.png`)
    expect(pngSize(join(coursePath, imagePath))).toEqual(pngSize(slideImage))
  }

  expect(doc.slides.find((slide) => slide.page === 2)?.notes).toContain('after the slide')
})
