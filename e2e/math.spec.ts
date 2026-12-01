import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

async function importDeck(
  app: ElectronApplication,
  libraryRoot: string
): Promise<{ window: Page; notesPath: string }> {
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
  await window.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  return { window, notesPath: join(libraryRoot, 'CS4451', 'Lecture 3.md') }
}

test('inline math: $$ shortcut, Ctrl+Shift+E with suggestions, click to edit, Esc to cancel', async () => {
  test.setTimeout(240_000)

  const userDataDir = mkdtempSync(join(tmpdir(), 'selida-userdata-'))
  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp(userDataDir)
  const { window, notesPath } = await importDeck(app, libraryRoot)

  const notes1 = window.locator('#slide-section-1 .slide-section-notes')
  const popover = window.getByRole('dialog', { name: /equation/ })
  const latexInput = popover.getByLabel('LaTeX')

  // 1. The $$...$$ typing shortcut turns into inline math, mid-sentence.
  await notes1.click()
  await window.keyboard.type('Area is $$x^2$$ ')
  await expect(notes1.locator('[data-type="inline-math"] .katex')).toHaveCount(1)
  await window.keyboard.type('units')
  await expect(notes1).toContainText('units')

  // 2. Ctrl+Shift+E opens an empty inline equation; "\fr" suggests \frac.
  await window.keyboard.press('Enter')
  await window.keyboard.type('Ratio ')
  await window.keyboard.press('Control+Shift+E')
  await expect(popover).toBeVisible()
  await expect(latexInput).toBeFocused()
  await window.keyboard.type('\\fr')
  const suggestions = popover.getByRole('listbox', { name: 'LaTeX commands' })
  await expect(suggestions.getByRole('option').first()).toContainText('\\frac')
  await expect(suggestions.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
  await window.keyboard.press('Enter')
  await expect(latexInput).toHaveValue('\\frac{}{}')
  await expect(suggestions).toBeHidden()
  // The caret landed inside the first {} - type the numerator, then Tab
  // jumps to the denominator.
  await window.keyboard.type('a')
  await window.keyboard.press('Tab')
  // Typing "}" out of habit types over the existing brace, not a second one.
  await window.keyboard.type('b}')
  await expect(latexInput).toHaveValue('\\frac{a}{b}')
  // Live preview renders while typing.
  await expect(popover.locator('.math-popover-preview .katex')).toBeVisible()
  // Invalid LaTeX shows its error once typing pauses.
  await window.keyboard.type('}')
  await expect(popover.locator('.math-popover-error')).toBeVisible()
  await window.keyboard.press('Backspace')
  await expect(popover.locator('.math-popover-error')).toBeHidden()
  await window.keyboard.press('Enter')
  await expect(popover).toBeHidden()
  await expect(notes1.locator('[data-type="inline-math"]')).toHaveCount(2)
  // Focus went back to the notes, right after the new equation.
  await window.keyboard.type(' done')
  await expect(notes1).toContainText('done')

  // 3. Clicking an existing equation opens it for editing.
  await notes1.locator('[data-type="inline-math"]').first().click()
  await expect(popover).toBeVisible()
  await expect(latexInput).toHaveValue('x^2')
  await latexInput.fill('x^3')
  await window.keyboard.press('Enter')
  await expect(popover).toBeHidden()
  await expect(notes1.locator('[data-type="inline-math"]').first()).toHaveAttribute(
    'data-latex',
    'x^3'
  )

  // 4. Esc cancels an edit without changing the equation.
  await notes1.locator('[data-type="inline-math"]').first().click()
  await latexInput.fill('y')
  await window.keyboard.press('Escape')
  await expect(popover).toBeHidden()
  await expect(notes1.locator('[data-type="inline-math"]').first()).toHaveAttribute(
    'data-latex',
    'x^3'
  )

  // 5. A "$" can't be saved (it would break the Markdown), and clicking
  // away with one in the box keeps the popover open instead of losing it.
  await notes1.locator('[data-type="inline-math"]').first().click()
  await latexInput.fill('5$')
  await expect(popover).toContainText('can’t contain')
  await expect(popover.getByRole('button', { name: 'Done' })).toBeDisabled()
  await window.locator('.slide-viewer-controls').click()
  await expect(popover).toBeVisible()
  await latexInput.fill('x^3')
  // ...and clicking away with valid LaTeX saves it.
  await window.locator('.slide-viewer-controls').click()
  await expect(popover).toBeHidden()

  await app.close()

  const saved = readFileSync(notesPath, 'utf-8')
  expect(saved).toContain('Area is $x^3$ units')
  expect(saved).toContain('Ratio $\\frac{a}{b}$ done')

  // Round-trips through a reopen.
  const app2 = await launchIsolatedApp(userDataDir)
  const window2 = await app2.firstWindow()
  await expect(window2.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  const reopened = window2.locator('#slide-section-1 .slide-section-notes')
  await expect(reopened.locator('[data-type="inline-math"] .katex')).toHaveCount(2)
  await app2.close()
})

test('block math from the slash menu uses the same popover and can be edited', async () => {
  test.setTimeout(240_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()
  const { window, notesPath } = await importDeck(app, libraryRoot)

  const notes1 = window.locator('#slide-section-1 .slide-section-notes')
  const popover = window.getByRole('dialog', { name: /equation/ })
  const latexInput = popover.getByLabel('LaTeX')

  await notes1.click()
  await window.keyboard.type('/math')
  await window.getByText('Block equation, rendered with KaTeX').waitFor()
  await window.keyboard.press('Enter')
  await expect(latexInput).toBeFocused()
  await window.keyboard.type('\\sum')
  await window.keyboard.press('Tab')
  // The caret is inside the first {} - fill it, then jump past the rest.
  await window.keyboard.type('i=1')
  await expect(latexInput).toHaveValue('\\sum_{i=1}^{}')
  await window.keyboard.press('End')
  await window.keyboard.press('Shift+Enter')
  await window.keyboard.type('x_i')
  await expect(latexInput).toHaveValue('\\sum_{i=1}^{}\nx_i')
  await window.keyboard.press('Enter')
  await expect(popover).toBeHidden()
  await expect(notes1.locator('[data-type="block-math"] .katex')).toBeVisible()
  // Typing continues in a paragraph below the equation.
  await window.keyboard.type('after')
  await expect(notes1.locator('p', { hasText: 'after' })).toBeVisible()

  // Click to edit; clearing it and saving deletes the equation.
  await notes1.locator('[data-type="block-math"]').click()
  await expect(latexInput).toHaveValue('\\sum_{i=1}^{}\nx_i')
  await latexInput.fill('E = mc^2')
  await window.keyboard.press('Enter')
  await expect(notes1.locator('[data-type="block-math"]')).toHaveAttribute('data-latex', 'E = mc^2')

  // Cancelling a brand-new equation leaves nothing behind.
  await notes1.locator('p', { hasText: 'after' }).click()
  await window.keyboard.press('End')
  // ProseMirror picks up a native caret move (End) from the browser's
  // async selectionchange event; typing first makes sure that's landed
  // before the shortcut reads the cursor position. (Only a script can hit
  // End and Ctrl+Shift+E within the same millisecond.)
  await window.keyboard.type(' more')
  await window.keyboard.press('Control+Shift+E')
  await window.keyboard.type('z')
  await window.keyboard.press('Escape')
  await expect(popover).toBeHidden()
  await expect(notes1.locator('[data-type="inline-math"]')).toHaveCount(0)
  await window.keyboard.type('!')
  await expect(notes1).toContainText('after more!')

  await app.close()
  const saved = readFileSync(notesPath, 'utf-8')
  expect(saved).toContain('$$\nE = mc^2\n$$')
  expect(saved).toContain('after more!')
})
