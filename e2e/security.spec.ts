import { test, expect } from '@playwright/test'
import { launchIsolatedApp } from './launch-app'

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
