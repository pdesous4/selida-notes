import { test, expect, type Page } from '@playwright/test'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseNotesDocument } from '../src/notes-format'
import { createUserDataDir, launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

// Width and height of a JPEG, read from its start-of-frame header - enough
// to check a big photo really was scaled down, without an image library.
function jpegSize(bytes: Buffer): { width: number; height: number } {
  let offset = 2
  while (offset < bytes.length) {
    const marker = bytes[offset + 1]
    const length = bytes.readUInt16BE(offset + 2)
    // SOF0-SOF15, except the DHT/JPG/DAC markers that share the range.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) }
    }
    offset += 2 + length
  }
  throw new Error('no JPEG frame header found')
}

// Pastes (or drops) a generated image into the notes the way the OS would
// deliver one: as a File in the event's DataTransfer. Returns the size in
// bytes of the image handed over.
async function sendImage(
  window: Page,
  how: 'paste' | 'drop',
  image: { width: number; height: number; type: 'image/png' | 'image/jpeg' },
  dropAt?: { x: number; y: number }
): Promise<number> {
  return window.evaluate(
    async ({ how, image, dropAt }) => {
      const canvas = new OffscreenCanvas(image.width, image.height)
      const context = canvas.getContext('2d')!
      // Some detail, so the image isn't a trivially compressible flat fill.
      for (let x = 0; x < image.width; x += 40) {
        context.fillStyle = `hsl(${(x / image.width) * 360}, 70%, 50%)`
        context.fillRect(x, 0, 40, image.height)
      }
      const blob = await canvas.convertToBlob({ type: image.type, quality: 0.95 })
      const extension = image.type === 'image/png' ? 'png' : 'jpg'
      const file = new File([blob], `whiteboard.${extension}`, { type: image.type })
      const data = new DataTransfer()
      data.items.add(file)

      const editor = document.querySelector('.ProseMirror')!
      if (how === 'paste') {
        editor.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
        )
      } else {
        editor.dispatchEvent(
          new DragEvent('drop', {
            dataTransfer: data,
            clientX: dropAt!.x,
            clientY: dropAt!.y,
            bubbles: true,
            cancelable: true
          })
        )
      }
      return blob.size
    },
    { how, image, dropAt }
  )
}

test('images pasted or dropped into the notes are saved to assets and survive a restart', async () => {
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
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  // Paste a small screenshot-sized PNG at the cursor, in slide 2's notes.
  await window.getByRole('button', { name: 'Next' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 2 of')
  const pastedSize = await sendImage(window, 'paste', {
    width: 400,
    height: 300,
    type: 'image/png'
  })
  await expect(window.locator('#slide-section-2 .note-image')).toHaveCount(1)

  // Drop a big phone-photo-sized JPEG onto slide 3's notes.
  const slide3Notes = window.locator('#slide-section-3 .slide-section-notes')
  await slide3Notes.scrollIntoViewIfNeeded()
  const box = await slide3Notes.boundingBox()
  if (!box) throw new Error('slide 3 notes have no bounding box')
  await sendImage(
    window,
    'drop',
    { width: 4000, height: 3000, type: 'image/jpeg' },
    { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  )
  await expect(window.locator('#slide-section-3 .note-image')).toHaveCount(1)

  // Plain text still pastes as text - only image files are intercepted.
  await window.locator('#slide-section-3 .slide-section-notes p').last().click()
  await window.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', 'Pasted words, not an image.')
    document
      .querySelector('.ProseMirror')!
      .dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
      )
  })
  await expect(window.locator('#slide-section-3')).toContainText('Pasted words, not an image.')

  await app.close()

  // Both are in the saved notes as ordinary image lines, pointing at files
  // in the course's assets folder. The deck name has a space, so the path
  // is written in <...> - without that, the line is read back as plain text
  // on the next open (see note-image.ts).
  const coursePath = join(libraryRoot, 'CS4451')
  const imagePath = (page: number): string => {
    const doc = parseNotesDocument(readFileSync(join(coursePath, 'Lecture 3.md'), 'utf-8'))
    const notes = doc.slides.find((slide) => slide.page === page)?.notes ?? ''
    const match = notes.match(new RegExp(`!\\[image on slide ${page}\\]\\(<(assets/[^>]+)>\\)`))
    if (!match) throw new Error(`no image line in slide ${page}'s notes: ${notes}`)
    return match[1]
  }

  // The small PNG is kept byte for byte.
  const pasted = imagePath(2)
  expect(pasted).toMatch(/^assets\/Lecture 3-image-2-\d+\.png$/)
  expect(readFileSync(join(coursePath, pasted)).length).toBe(pastedSize)

  // The big photo was scaled down to 2000px wide, aspect ratio kept.
  const dropped = imagePath(3)
  expect(dropped).toMatch(/^assets\/Lecture 3-image-3-\d+\.jpg$/)
  expect(jpegSize(readFileSync(join(coursePath, dropped)))).toEqual({ width: 2000, height: 1500 })

  // And both are still there after reopening the app - in the editor, and
  // in the file once it's been saved again. Before the fix, reopening read
  // each image line back as plain text and the next save wrote it out that
  // way, losing the link to the file.
  const reopened = await launchIsolatedApp(userDataDir)
  const reopenedWindow = await reopened.firstWindow()
  await expect(reopenedWindow.locator('.note-image')).toHaveCount(2, { timeout: 60_000 })
  await reopenedWindow.locator('#slide-section-1 .slide-section-notes').click()
  await reopenedWindow.keyboard.type('Edited after reopening.')
  await reopened.close()
  expect(imagePath(2)).toBe(pasted)
  expect(imagePath(3)).toBe(dropped)
})
