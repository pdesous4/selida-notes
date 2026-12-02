import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync, statSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseNotesDocument } from '../src/notes-format'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

const SCREENSHOT_DIR = join(__dirname, 'screenshots')

test('snips a region of a slide into the current slide notes', async () => {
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

  await window.screenshot({ path: join(SCREENSHOT_DIR, '01-editor-loaded.png') })

  await window.getByRole('button', { name: 'Snip' }).click()

  const frameBox = await window.locator('.slide-viewer-frame').boundingBox()
  if (!frameBox) throw new Error('slide-viewer-frame has no bounding box')

  const from = { x: frameBox.x + frameBox.width * 0.15, y: frameBox.y + frameBox.height * 0.15 }
  const to = { x: frameBox.x + frameBox.width * 0.6, y: frameBox.y + frameBox.height * 0.55 }

  await window.mouse.move(from.x, from.y)
  await window.mouse.down()
  await window.mouse.move(to.x, to.y, { steps: 10 })
  await window.screenshot({ path: join(SCREENSHOT_DIR, '02-snip-drag.png') })
  await window.mouse.up()

  await expect(window.locator('.note-image')).toBeVisible()
  await window.screenshot({ path: join(SCREENSHOT_DIR, '03-snip-inserted.png') })

  await app.close()

  const coursePath = join(libraryRoot, 'CS4451')
  const markdown = readFileSync(join(coursePath, 'Lecture 3.md'), 'utf-8')
  const doc = parseNotesDocument(markdown)

  const slide1 = doc.slides.find((slide) => slide.page === 1)
  // "Lecture 3" has a space, so the path is written in <...> (see
  // note-image.ts) - a bare space would make the line plain text on reopen.
  expect(slide1?.notes).toMatch(/^!\[snip from slide 1\]\(<assets\/.+\.png>\)$/)

  const snipPath = slide1?.notes.match(/\(<([^>]+)>\)/)?.[1]
  expect(snipPath).toBeTruthy()
  if (snipPath) {
    expect(statSync(join(coursePath, snipPath)).size).toBeGreaterThan(0)
  }
})

test('snips two regions of the same slide into two separate images', async () => {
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

  const frameBox = await window.locator('.slide-viewer-frame').boundingBox()
  if (!frameBox) throw new Error('slide-viewer-frame has no bounding box')

  async function snip(fromFrac: number, toFrac: number): Promise<void> {
    await window.getByRole('button', { name: 'Snip' }).click()
    const from = {
      x: frameBox!.x + frameBox!.width * fromFrac,
      y: frameBox!.y + frameBox!.height * 0.1
    }
    const to = {
      x: frameBox!.x + frameBox!.width * toFrac,
      y: frameBox!.y + frameBox!.height * 0.3
    }
    await window.mouse.move(from.x, from.y)
    await window.mouse.down()
    await window.mouse.move(to.x, to.y, { steps: 10 })
    await window.mouse.up()
  }

  await snip(0.1, 0.4)
  await expect(window.locator('.note-image')).toHaveCount(1)

  await snip(0.5, 0.8)
  await expect(window.locator('.note-image')).toHaveCount(2)

  await app.close()

  const coursePath = join(libraryRoot, 'CS4451')
  const markdown = readFileSync(join(coursePath, 'Lecture 3.md'), 'utf-8')
  const doc = parseNotesDocument(markdown)

  const slide1 = doc.slides.find((slide) => slide.page === 1)
  const snipLines = slide1?.notes.split('\n').filter((line) => line.startsWith('!['))
  expect(snipLines).toHaveLength(2)
  expect(new Set(snipLines).size).toBe(2)
})
