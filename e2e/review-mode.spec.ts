import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('Review mode flips through only the starred slides, and jumps to one on request', async () => {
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

  // Nothing starred yet - Review mode should say so, not show a blank panel.
  await window.getByRole('button', { name: 'Review' }).click()
  await expect(window.getByRole('dialog', { name: 'Review starred slides' })).toContainText(
    'No starred slides yet.'
  )
  await window.getByRole('button', { name: 'Close' }).click()

  // Star slides 1 and 3 (skipping 2), out of heading-click order, to prove
  // the review list follows deck order rather than click order.
  await window.locator('#slide-section-1 [data-bookmark-toggle]').click()
  await window.keyboard.press('Alt+ArrowRight')
  await window.keyboard.press('Alt+ArrowRight')
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 3 of')
  await window.locator('#slide-section-3 [data-bookmark-toggle]').click()

  await window.getByRole('button', { name: 'Review' }).click()
  const dialog = window.getByRole('dialog', { name: 'Review starred slides' })
  await expect(dialog).toContainText('Starred 1 of 2 (Slide 1)')

  await dialog.getByRole('button', { name: 'Next' }).click()
  await expect(dialog).toContainText('Starred 2 of 2 (Slide 3)')
  await expect(dialog.getByRole('button', { name: 'Next' })).toBeDisabled()

  await dialog.getByRole('button', { name: 'Go to this slide' }).click()

  // Jumping closes the modal and lands the main view on slide 3.
  await expect(dialog).toHaveCount(0)
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 3 of')

  // The notes cursor actually landed there too, not just the slide viewer -
  // a real bug once (the modal's own focus-restore-on-close fired after
  // this jump's own focus-the-editor call and stole focus right back to
  // the Review button), caught by typing immediately after and checking it
  // actually landed in slide 3's notes rather than just the viewer number.
  await window.keyboard.type('typed right after jumping from Review')
  await expect(window.locator('#slide-section-3 .slide-section-notes')).toContainText(
    'typed right after jumping from Review'
  )

  await app.close()
})
