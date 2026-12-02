import { test, expect } from '@playwright/test'
import { copyFileSync, mkdtempSync, readdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

test('the image protocol serves only image files inside the library', async () => {
  test.setTimeout(180_000)
  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()
  await app.evaluate(
    ({ dialog }, { libraryRoot, deckPath }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return { canceled: false, filePaths: [call === 1 ? libraryRoot : deckPath] }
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

  // A slide image inside the library, and an identical copy outside it.
  const assets = join(libraryRoot, 'CS4451', 'assets')
  const inside = join(
    assets,
    readdirSync(assets).find((name) => name.endsWith('.png'))!
  )
  const outside = join(mkdtempSync(join(tmpdir(), 'selida-outside-')), 'photo.png')
  copyFileSync(inside, outside)

  const loads = (path: string): Promise<boolean> =>
    window.evaluate(
      (url) =>
        new Promise<boolean>((resolve) => {
          const image = new Image()
          image.onload = () => resolve(true)
          image.onerror = () => resolve(false)
          image.src = url
        }),
      `selida-asset://local/${encodeURIComponent(path)}`
    )

  expect(await loads(inside)).toBe(true)
  expect(await loads(outside)).toBe(false)
  expect(await loads(join(libraryRoot, 'CS4451', 'Lecture 3.md'))).toBe(false)

  await app.close()
})

// What the app refuses even if its own page asks: these simulate the page
// being compromised (say, by a malicious slide deck exploiting a future
// PDF.js bug) by calling the app's APIs directly from the page.

test('only web and email links are handed to the operating system', async () => {
  const app = await launchIsolatedApp()
  await app.evaluate(({ shell }) => {
    const opened: string[] = []
    ;(globalThis as { opened?: string[] }).opened = opened
    shell.openExternal = async (url: string) => {
      opened.push(url)
    }
  })
  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).waitFor()

  await window.evaluate(() => {
    for (const url of [
      'https://example.com/',
      'mailto:prof@example.edu',
      'file:///C:/Windows/System32/calc.exe',
      'ms-msdt:/id PCWDiagnostic',
      'search-ms:query=notes'
    ]) {
      window.open(url, '_blank')
    }
  })

  await expect
    .poll(() => app.evaluate(() => (globalThis as { opened?: string[] }).opened))
    .toEqual(['https://example.com/', 'mailto:prof@example.edu'])
  // Still nothing else after a moment.
  await new Promise((resolve) => setTimeout(resolve, 500))
  expect(await app.evaluate(() => (globalThis as { opened?: string[] }).opened)).toHaveLength(2)

  await app.close()
})
