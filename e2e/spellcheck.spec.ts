import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

// Right-clicking a misspelled word in the notes offers suggestions, and
// picking one fixes the word. Native menus are invisible to Playwright, so
// the test records the template the app hands to Electron's Menu (in the
// main process) and clicks an item through it - everything up to that
// point is real: Chromium's spell checker, the right-click, the event.
test('right-clicking a misspelled word offers spelling suggestions that fix it', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()
  await app.evaluate(
    ({ dialog, Menu }, { libraryRoot, deckPath }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return { canceled: false, filePaths: [call === 1 ? libraryRoot : deckPath] }
      }) as typeof dialog.showOpenDialog

      const g = globalThis as unknown as { lastMenu?: Electron.MenuItemConstructorOptions[] }
      const build = Menu.buildFromTemplate.bind(Menu)
      Menu.buildFromTemplate = (template) => {
        g.lastMenu = template as Electron.MenuItemConstructorOptions[]
        const menu = build(template)
        menu.popup = () => {} // never block the test on a real native menu
        return menu
      }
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

  const notes = window.locator('#slide-section-1 .slide-section-notes')
  await notes.click()
  await window.keyboard.type('the profesor said this ')

  const labels = (): Promise<string[]> =>
    app.evaluate(() => {
      const g = globalThis as unknown as { lastMenu?: { label?: string; role?: string }[] }
      return (g.lastMenu ?? []).map((item) => item.label ?? item.role ?? '-')
    })

  // Right-click on the word itself - a locator click would hit the middle
  // of the whole paragraph, which can be empty space past the text.
  const wordCenter = await notes.evaluate((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const index = node.textContent?.indexOf('profesor') ?? -1
      if (index < 0) continue
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + 'profesor'.length)
      const rect = range.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    }
    throw new Error('word not found')
  })

  // Spell checking runs asynchronously after typing; retry the right-click
  // until the word has been checked and the menu offers suggestions.
  await expect(async () => {
    await window.mouse.click(wordCenter.x, wordCenter.y, { button: 'right' })
    expect(await labels()).toContain('professor')
  }).toPass({ timeout: 20_000 })
  expect(await labels()).toContain('Add "profesor" to dictionary')
  expect(await labels()).toEqual(expect.arrayContaining(['cut', 'copy', 'paste', 'selectAll']))

  // Clicking the suggestion replaces the word in the notes.
  await app.evaluate(({ BrowserWindow }) => {
    const g = globalThis as unknown as {
      lastMenu: { label?: string; click?: (...args: unknown[]) => void }[]
    }
    g.lastMenu
      .find((item) => item.label === 'professor')
      ?.click?.({}, BrowserWindow.getAllWindows()[0], {})
  })
  await expect(notes).toContainText('the professor said this')

  await app.close()
})
