import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

// Launches the app with a fresh library and Lecture 3 imported into CS4451.
async function startWithImportedDeck(): Promise<{
  app: ElectronApplication
  window: Page
  libraryRoot: string
}> {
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
  return { app, window, libraryRoot }
}

test('the app refuses file paths outside the notes library, even from its own page', async () => {
  test.setTimeout(180_000)
  const { app, window, libraryRoot } = await startWithImportedDeck()

  // Somewhere else on disk: a folder with a notes-like file and a text file.
  const outside = mkdtempSync(join(tmpdir(), 'selida-outside-'))
  const outsideNotes = join(outside, 'secret.md')
  writeFileSync(outsideNotes, 'not yours')
  const outsideCourse = join(outside, 'Course')
  mkdirSync(outsideCourse)

  // Each call is made straight from the page, as a compromised page would.
  const refused = (call: string, ...args: unknown[]): Promise<string> =>
    window.evaluate(
      async ({ call, args }) => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any -- calling by name
          await (window.api as any)[call](...args)
          return 'allowed'
        } catch (error) {
          return String(error)
        }
      },
      { call, args }
    )

  const notInLibrary = /not in your notes library/
  expect(await refused('readNotesFile', outsideNotes)).toMatch(notInLibrary)
  expect(await refused('writeNotesFile', join(outside, 'written.md'), 'x')).toMatch(notInLibrary)
  expect(await refused('deleteCourse', outsideCourse)).toMatch(notInLibrary)
  expect(await refused('renameCourse', outsideCourse, 'Renamed')).toMatch(notInLibrary)
  expect(await refused('listCourses', outside)).toMatch(notInLibrary)
  expect(await refused('exportCourse', outsideCourse)).toMatch(notInLibrary)
  expect(await refused('saveNoteImage', outsideCourse, 'x.png', new Uint8Array(4))).toMatch(
    notInLibrary
  )
  // Inside the library, but not a notes file.
  expect(await refused('writeNotesFile', join(libraryRoot, 'CS4451', 'evil.bat'), 'x')).toMatch(
    /Expected a \.md file/
  )
  // Decks can come from anywhere, but only PDFs are read.
  expect(await refused('readFileBytes', outsideNotes)).toMatch(/Expected a \.pdf file/)

  // Nothing outside the library was touched.
  expect(existsSync(join(outside, 'written.md'))).toBe(false)
  expect(existsSync(outsideCourse)).toBe(true)
  expect(existsSync(join(libraryRoot, 'CS4451', 'evil.bat'))).toBe(false)

  // The library itself still works normally.
  expect(await refused('listCourses', libraryRoot)).toBe('allowed')

  await app.close()
})

test('the image protocol serves only image files inside the library', async () => {
  test.setTimeout(180_000)
  const { app, window, libraryRoot } = await startWithImportedDeck()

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

test('the page gets only the app API: no Node.js and no general IPC access', async () => {
  const app = await launchIsolatedApp()
  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).waitFor()

  const exposed = await window.evaluate(() => ({
    api: typeof window.api,
    electron: typeof (window as unknown as { electron?: unknown }).electron,
    require: typeof (globalThis as { require?: unknown }).require,
    process: typeof (globalThis as { process?: unknown }).process
  }))
  expect(exposed).toEqual({
    api: 'object',
    electron: 'undefined',
    require: 'undefined',
    process: 'undefined'
  })

  // The window really is sandboxed.
  expect(
    await app.evaluate(
      ({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()?.sandbox
    )
  ).toBe(true)

  await app.close()
})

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
