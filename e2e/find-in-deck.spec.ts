import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

test('Ctrl+F finds text in the open deck, steps through matches, and follows with the slides', async () => {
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
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  const position = window.locator('.slide-viewer-controls')
  await expect(position).toContainText('Slide 1 of', { timeout: 150_000 })

  // Notes on slides 1, 4 and 6 that mention "pivot".
  async function goToSlide(page: number): Promise<void> {
    await window.getByRole('button', { name: 'Outline' }).click()
    await window
      .getByRole('dialog', { name: 'Slide outline' })
      .getByRole('button', { name: `Slide ${page}`, exact: true })
      .click()
    await expect(position).toContainText(`Slide ${page} of`)
  }
  await goToSlide(1)
  await window.keyboard.type('Pivot choice matters.')
  await goToSlide(4)
  await window.keyboard.type('A bad pivot is slow.')
  await goToSlide(6)
  await window.keyboard.type('Bold claim: the PIVOT decides everything.')

  // Back on slide 1, Ctrl+F opens the bar with focus in it.
  await goToSlide(1)
  await window.keyboard.press('Control+f')
  const input = window.getByRole('textbox', { name: 'Find in notes' })
  await expect(input).toBeFocused()

  // Every match is highlighted, ignoring case. The first one after the
  // cursor (end of slide 1's notes) is current, and the slides follow.
  await input.fill('pivot')
  const status = window.locator('.find-bar-status')
  await expect(status).toHaveText('2 of 3')
  await expect(window.locator('.find-match')).toHaveCount(3)
  await expect(window.locator('.find-match-current')).toHaveText('pivot')
  await expect(window.locator('#slide-section-4 .find-match-current')).toHaveCount(1)
  await expect(position).toContainText('Slide 4 of')

  // Enter steps forward and wraps around; Shift+Enter steps back.
  await input.press('Enter')
  await expect(status).toHaveText('3 of 3')
  await expect(window.locator('.find-match-current')).toHaveText('PIVOT')
  await expect(position).toContainText('Slide 6 of')
  await input.press('Enter')
  await expect(status).toHaveText('1 of 3')
  await expect(position).toContainText('Slide 1 of')
  await input.press('Shift+Enter')
  await expect(status).toHaveText('3 of 3')
  await expect(position).toContainText('Slide 6 of')

  // The buttons do the same.
  await window.getByRole('button', { name: 'Previous match' }).click()
  await expect(status).toHaveText('2 of 3')

  // No match: says so, highlights nothing.
  await input.fill('quicksort')
  await expect(status).toHaveText('No matches')
  await expect(window.locator('.find-match')).toHaveCount(0)

  // Pressing Ctrl+F again while open refocuses the same bar.
  await input.fill('pivot')
  await window.locator('.ProseMirror').click()
  await window.keyboard.press('Control+f')
  await expect(input).toBeFocused()
  await expect(window.locator('.find-bar')).toHaveCount(1)

  // Escape closes it, clears the highlights, and puts you back in the notes
  // at the match - typing adds text there rather than replacing the match.
  // (Clicking into the notes above moved the cursor, so step to slide 4's
  // match explicitly. The click doesn't change which match is current, so
  // the status can already say "2 of 3" with the cursor somewhere else -
  // always step at least once: from match N, it takes (2 - N) mod 3 steps
  // to reach match 2, or a full lap of 3 when that's 0.)
  const startAt = Number((await status.textContent())?.split(' ')[0])
  const steps = (2 - startAt + 3) % 3 || 3
  for (let i = 0; i < steps; i++) await input.press('Enter')
  await expect(status).toHaveText('2 of 3')
  await input.press('Escape')
  await expect(window.locator('.find-bar')).toHaveCount(0)
  await expect(window.locator('.find-match')).toHaveCount(0)
  await expect(window.locator('.ProseMirror')).toBeFocused()
  await window.keyboard.type(' (median of three)')
  await expect(window.locator('#slide-section-4')).toContainText(
    'A bad pivot (median of three) is slow.'
  )

  await app.close()
})
