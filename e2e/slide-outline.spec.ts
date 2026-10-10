import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('the slide outline jumps straight to a slide, skipping Prev/Next entirely', async () => {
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

  await window.getByRole('button', { name: 'Outline' }).click()
  const dialog = window.getByRole('dialog', { name: 'Slide outline' })
  await expect(dialog).toBeVisible()

  // Slide 1's thumbnail is marked as the current one.
  await expect(dialog.getByRole('button', { name: 'Slide 1', exact: true })).toHaveAttribute(
    'aria-current',
    'true'
  )

  await dialog.getByRole('button', { name: 'Slide 12', exact: true }).click()

  await expect(dialog).toHaveCount(0)
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 12 of')

  // The notes cursor followed the jump too, the same way clicking Next does.
  await window.keyboard.type('jumped here via the outline')
  await expect(window.locator('#slide-section-12 .slide-section-notes')).toContainText(
    'jumped here via the outline'
  )

  await app.close()
})
