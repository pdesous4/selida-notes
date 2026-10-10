import { test, expect } from '@playwright/test'
import { launchIsolatedApp } from './launch-app'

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
  expect(light).toBe('rgb(255, 255, 255)')

  await window.emulateMedia({ colorScheme: 'dark' })
  const dark = await bodyBackground()
  expect(dark).toBe('rgb(27, 27, 31)')

  expect(light).not.toBe(dark)

  await app.close()
})
