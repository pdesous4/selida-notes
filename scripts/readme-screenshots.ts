import { test, expect, type Page } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from '../e2e/launch-app'
import { LECTURE_2, LECTURE_3 } from '../e2e/fixtures'

// See screenshots.config.ts. Run with `npm run screenshots`; writes
// docs/images/*.png.

const IMAGES = join(__dirname, '..', 'docs', 'images')

async function goToSlide(window: Page, page: number): Promise<void> {
  await window.getByRole('button', { name: 'Outline' }).click()
  await window
    .getByRole('dialog', { name: 'Slide outline' })
    .getByRole('button', { name: `Slide ${page}`, exact: true })
    .click()
  await expect(window.locator('.slide-viewer-controls')).toContainText(`Slide ${page} of`)
}

test('README screenshots', async () => {
  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-screenshots-'))
  const app = await launchIsolatedApp()
  const decks = [LECTURE_3, LECTURE_2]
  await app.evaluate(
    ({ dialog }, { libraryRoot, decks }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return { canceled: false, filePaths: [call === 1 ? libraryRoot : decks[call - 2]] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot, decks }
  )
  const window = await app.firstWindow()
  await window.setViewportSize({ width: 1280, height: 800 })

  // Lecture 3, slide by slide, with notes on a few slides.
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS 2210')
  await window.getByLabel(/Slide by slide/).check()
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  await goToSlide(window, 4)
  await window.keyboard.type('Good when the input is already nearly sorted.')

  await goToSlide(window, 5)
  await window.keyboard.type('### Why insertion sort wins here')
  await window.keyboard.press('Enter')
  await window.keyboard.type('- Both are $$O(n^2)$$ in the worst case')
  await window.keyboard.press('Enter')
  await window.keyboard.type('Insertion sort stops early on sorted runs')
  await window.keyboard.press('Enter')
  await window.keyboard.type('Selection sort always scans the rest of the array')
  await window.keyboard.press('Enter')
  await window.keyboard.press('Enter')
  await window.keyboard.type('Prof: this comparison is on the midterm.')
  await window.waitForTimeout(600)

  // The editor, in both themes (the README shows whichever matches the
  // reader's GitHub theme). The theme follows the color scheme Windows
  // reports, emulated here - Playwright pins it to light otherwise, and
  // clicking the in-app switch would take focus out of the notes.
  await window.emulateMedia({ colorScheme: 'light' })
  await window.waitForTimeout(400)
  await window.screenshot({ path: join(IMAGES, 'editor-light.png') })
  await window.emulateMedia({ colorScheme: 'dark' })
  await window.waitForTimeout(400)
  await window.screenshot({ path: join(IMAGES, 'editor-dark.png') })
  await window.emulateMedia({ colorScheme: 'light' })
  await window.waitForTimeout(400)

  // The equation editor with LaTeX suggestions, cropped to the notes.
  await window.keyboard.press('Enter')
  await window.keyboard.type('Merge sort: ')
  await window.keyboard.press('Control+Shift+E')
  await window.keyboard.type('O(n \\lo')
  const popover = window.locator('.math-popover')
  await expect(popover).toBeVisible()
  await window.waitForTimeout(400)
  const box = await popover.boundingBox()
  const pane = await window.locator('.notes-editor').boundingBox()
  if (!box || !pane) throw new Error('math popover or notes pane not found')
  const top = Math.max(pane.y, box.y - 120)
  await window.screenshot({
    path: join(IMAGES, 'math-suggestions.png'),
    clip: { x: pane.x, y: top, width: pane.width, height: box.y + box.height + 24 - top }
  })
  await window.keyboard.press('Escape')

  // Home, with a second course, so the library list has something in it.
  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'Import a new deck...' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS 2214')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS 2210', exact: true }).click()
  await window.waitForTimeout(400)
  // Cropped to the content - Home is mostly empty space below the list.
  await window.screenshot({
    path: join(IMAGES, 'home.png'),
    clip: { x: 0, y: 0, width: 1280, height: 480 }
  })

  await app.close()
})
