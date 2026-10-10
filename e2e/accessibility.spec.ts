import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

async function importDeck(app: Awaited<ReturnType<typeof launchIsolatedApp>>): Promise<void> {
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
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
}

test('Escape closes a modal and restores focus to the button that opened it', async () => {
  test.setTimeout(180_000)

  const app = await launchIsolatedApp()
  await importDeck(app)
  const window = await app.firstWindow()

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  const renameTrigger = window.getByRole('button', { name: 'Rename CS4451' })
  await renameTrigger.click()

  const dialog = window.getByRole('dialog', { name: 'Rename course' })
  await expect(dialog).toBeVisible()
  // autoFocus already puts focus on the name input - the trap shouldn't
  // fight that by moving it anywhere else.
  await expect(window.getByLabel('New name')).toBeFocused()

  await window.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(renameTrigger).toBeFocused()

  await app.close()
})

test('Tab wraps focus within an open modal instead of escaping it', async () => {
  test.setTimeout(180_000)

  const app = await launchIsolatedApp()
  await importDeck(app)
  const window = await app.firstWindow()

  await window.getByRole('button', { name: 'Home' }).click()
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await window.getByRole('button', { name: 'Delete CS4451' }).click()

  const dialog = window.getByRole('alertdialog', { name: 'Delete course' })
  await expect(dialog).toBeVisible()

  const cancelButton = dialog.getByRole('button', { name: 'Cancel' })
  const deleteButton = dialog.getByRole('button', { name: 'Delete', exact: true })
  await expect(cancelButton).toBeFocused()

  // Shift+Tab from the first item wraps to the last.
  await window.keyboard.press('Shift+Tab')
  await expect(deleteButton).toBeFocused()

  // Tab from the last item wraps back to the first.
  await window.keyboard.press('Tab')
  await expect(cancelButton).toBeFocused()

  await window.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await app.close()
})

test('the bookmark star has an accessible name that reflects its state', async () => {
  test.setTimeout(180_000)

  const app = await launchIsolatedApp()
  await importDeck(app)
  const window = await app.firstWindow()

  const star = window.locator('#slide-section-1 [data-bookmark-toggle]')
  await expect(star).toHaveAccessibleName('Bookmark this slide')
  await star.click()
  await expect(star).toHaveAccessibleName('Remove bookmark')

  await app.close()
})

test('the slide/notes divider resizes with the keyboard, not just the mouse', async () => {
  test.setTimeout(180_000)

  const app = await launchIsolatedApp()
  await importDeck(app)
  const window = await app.firstWindow()

  const resizer = window.getByRole('separator', { name: 'Resize slides and notes' })
  const before = Number(await resizer.getAttribute('aria-valuenow'))

  await resizer.focus()
  await window.keyboard.press('ArrowRight')
  await window.keyboard.press('ArrowRight')

  const after = Number(await resizer.getAttribute('aria-valuenow'))
  expect(after).toBeGreaterThan(before)

  await app.close()
})
