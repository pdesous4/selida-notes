import { test, expect } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp, createUserDataDir } from './launch-app'
import { LECTURE_3 } from './fixtures'

test('the app follows the OS light/dark preference, not a fixed dark theme', async () => {
  test.setTimeout(60_000)

  const app = await launchIsolatedApp()
  const window = await app.firstWindow()
  await window.locator('.app-placeholder').waitFor({ state: 'visible' })

  async function bodyBackground(): Promise<string> {
    return window.evaluate(() => getComputedStyle(document.body).backgroundColor)
  }

  await window.emulateMedia({ colorScheme: 'light' })
  const light = await bodyBackground()
  expect(light).toBe('rgb(255, 253, 250)')

  await window.emulateMedia({ colorScheme: 'dark' })
  const dark = await bodyBackground()
  expect(dark).toBe('rgb(28, 26, 23)')

  expect(light).not.toBe(dark)

  await app.close()
})

test('the in-app theme switch overrides Windows and is remembered after a restart', async () => {
  test.setTimeout(180_000)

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
  // Playwright pins pages to a light color scheme by default; turn that off
  // so the page sees what the app itself chose (nativeTheme.themeSource).
  await window.emulateMedia({ colorScheme: null })
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  const background = (): Promise<string> =>
    window.evaluate(() => getComputedStyle(document.body).backgroundColor)

  await window.getByRole('button', { name: 'Dark theme' }).click()
  await expect.poll(background).toBe('rgb(28, 26, 23)')
  await window.getByRole('button', { name: 'Light theme' }).click()
  await expect.poll(background).toBe('rgb(255, 253, 250)')
  await expect(window.getByRole('button', { name: 'Light theme' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )

  // Pick dark again and restart: the choice comes back without clicking.
  await window.getByRole('button', { name: 'Dark theme' }).click()
  await expect.poll(background).toBe('rgb(28, 26, 23)')
  await app.close()

  const reopened = await launchIsolatedApp(userDataDir)
  const reopenedWindow = await reopened.firstWindow()
  await reopenedWindow.emulateMedia({ colorScheme: null })
  await expect(reopenedWindow.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
    'aria-pressed',
    'true',
    { timeout: 60_000 }
  )
  await expect
    .poll(() => reopenedWindow.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .toBe('rgb(28, 26, 23)')

  await reopened.close()
})
